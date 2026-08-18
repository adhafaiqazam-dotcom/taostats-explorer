import http.server
import socketserver
import urllib.request
import urllib.parse
import json
import os
import ssl
import time

PORT = int(os.environ.get('PORT', 8080))
PUBLIC_DIR = os.path.dirname(__file__)

# In-Memory Cache (URL -> {data, timestamp, status})
CACHE = {}
CACHE_TTL = 20  # Cache duration in seconds to prevent 429 rate limit errors

class CustomHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=PUBLIC_DIR, **kwargs)

    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key')
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path.startswith('/api/proxy'):
            self.handle_proxy(parsed)
        else:
            super().do_GET()

    def handle_proxy(self, parsed):
        query_params = urllib.parse.parse_qs(parsed.query)
        
        endpoint = query_params.get('endpoint', ['delegation/v1'])[0]
        api_key = query_params.get('apiKey', ['tao-4416acd9-a9b5-4230-a15a-479ac987df6b:3c8fe956'])[0]
        
        forward_params = {}
        for key, vals in query_params.items():
            if key not in ['endpoint', 'apiKey']:
                forward_params[key] = vals[0]
        
        target_url = f"https://api.taostats.io/api/{endpoint}"
        if forward_params:
            target_url += "?" + urllib.parse.urlencode(forward_params)

        now = time.time()
        cache_key = f"{target_url}:{api_key}"

        # Return cached response if fresh
        if cache_key in CACHE:
            cached_entry = CACHE[cache_key]
            if now - cached_entry['timestamp'] < CACHE_TTL:
                self.send_response(cached_entry['status'])
                self.send_header('Content-Type', 'application/json')
                self.send_header('X-Cache', 'HIT')
                self.end_headers()
                self.wfile.write(cached_entry['data'])
                return

        headers = {
            "Authorization": api_key,
            "accept": "application/json",
            "User-Agent": "Taostats-Web-Explorer/1.0"
        }

        ctx = ssl.create_default_context()

        try:
            req = urllib.request.Request(target_url, headers=headers)
            with urllib.request.urlopen(req, timeout=15, context=ctx) as resp:
                data = resp.read()
                
                # Cache successful response
                CACHE[cache_key] = {
                    'data': data,
                    'timestamp': now,
                    'status': resp.status
                }

                self.send_response(resp.status)
                self.send_header('Content-Type', 'application/json')
                self.send_header('X-Cache', 'MISS')
                self.end_headers()
                self.wfile.write(data)

        except urllib.error.HTTPError as e:
            err_data = e.read()
            
            # If 429 Rate Limit hit and we have stale cache, serve stale cache!
            if e.code == 429 and cache_key in CACHE:
                cached_entry = CACHE[cache_key]
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('X-Cache', 'STALE-FALLBACK')
                self.end_headers()
                self.wfile.write(cached_entry['data'])
                return

            self.send_response(e.code)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(err_data if err_data else json.dumps({"error": str(e)}).encode('utf-8'))

        except Exception as e:
            self.send_response(500)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({"error": str(e)}).encode('utf-8'))

if __name__ == '__main__':
    print(f"Starting Taostats Explorer Server with Caching at http://localhost:{PORT}")
    with socketserver.TCPServer(("", PORT), CustomHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServer stopped.")
