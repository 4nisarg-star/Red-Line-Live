const http = require('http');

exports.handler = async (event, context) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.httpMethod !== 'GET') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' })
    };
  }

  try {
    const { key, stpid } = event.queryStringParameters || {};

    if (!key) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Missing API key' })
      };
    }

    if (!stpid) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Missing station IDs' })
      };
    }

    if (key.length < 20 || key.length > 100) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Invalid API key format' })
      };
    }

    if (!/^\d+(,\d+)*$/.test(stpid)) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Invalid station ID format' })
      };
    }

    const reqId = Math.random().toString(36).slice(2, 10);
    console.log(`[${reqId}] Fetching arrivals for stations: ${stpid}`);

    const ctaUrl = `http://lapi.transitchicago.com/api/1.0/ttarrivals.aspx?key=${encodeURIComponent(key)}&stpid=${encodeURIComponent(stpid)}&outputType=JSON`;

    const data = await fetchWithTimeout(ctaUrl, 5000);

    console.log(`[${reqId}] CTA response received`);

    let json;
    try {
      json = JSON.parse(data);
    } catch (e) {
      console.error(`[${reqId}] JSON parse error:`, e.message);
      return {
        statusCode: 502,
        headers,
        body: JSON.stringify({ error: 'Invalid response from CTA API' })
      };
    }

    if (json.ctatt?.errCd && json.ctatt.errCd !== '0') {
      console.log(`[${reqId}] CTA API error: ${json.ctatt.errNm}`);
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(json)
    };

  } catch (error) {
    console.error('Function error:', error.message);

    if (error.code === 'ETIMEDOUT' || error.message.includes('timeout')) {
      return {
        statusCode: 504,
        headers,
        body: JSON.stringify({ error: 'CTA API timeout' })
      };
    }

    return {
      statusCode: 502,
      headers,
      body: JSON.stringify({ error: 'Failed to fetch from CTA API' })
    };
  }
};

function fetchWithTimeout(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      req.destroy();
      reject(new Error('Request timeout'));
    }, timeoutMs);

    const req = http.get(url, (res) => {
      clearTimeout(timer);

      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        if (res.statusCode !== 200) {
          reject(new Error(`CTA API returned ${res.statusCode}`));
        } else {
          resolve(data);
        }
      });
    });

    req.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}
