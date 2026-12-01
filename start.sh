#!/bin/bash
# Start COPE proxy server
cd /data/data/com.termux/files/home/cope
echo "Starting COPE server..."
node server.js
echo "COPE server is running at http://localhost:4173"
echo "Press Ctrl+C to stop"