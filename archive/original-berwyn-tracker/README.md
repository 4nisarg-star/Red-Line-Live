# Berwyn CTA Tracker

Live CTA Red Line arrival display for Berwyn station.

## Deploy to Netlify (Easiest)

1. Zip this folder
2. Go to https://app.netlify.com/drop
3. Drag the zip file
4. Get your live URL!

## Use the App

1. Open the deployed URL on your iPhone
2. Paste your CTA API key (get free from https://www.transitchicago.com/developers/traintracker.aspx)
3. Add to Home Screen
4. Wall mount and enjoy!

## Files

- `index.html` - Main app (all-in-one file)
- `netlify/functions/arrivals.js` - CTA API proxy
- `netlify.toml` - Netlify config

## Features

✅ Chaos-hardened (14 failure scenarios tested)
✅ iOS kiosk mode optimized
✅ Auto-refresh every 30 seconds
✅ Wake lock keeps screen on
✅ Graceful error handling

Ready for production 24/7 wall-mounted deployment!
