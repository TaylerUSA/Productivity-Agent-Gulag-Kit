#!/usr/bin/env python3
"""Run the camp on your own computer, without a claude.ai page.
   python3 serve.py            then open http://localhost:8765
The crew's records live in data/camp.json: {"hq": {"main": {...}, "config": {...}}, "desks": {"id": {...}}, "deliveries": {"id": {...}}, "orders": {"id": {"read": true, "reply": "..."}}}.
Only Claude writes that file; the page looks at it every two seconds. Orders and reviews typed on the page go to data/orders.json, which only the page writes.
Another port: python3 serve.py 8770"""
import http.server, io, json, os, sys, tempfile, threading
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, 'data', 'orders.json'); LOCK = threading.Lock()
def read():
    try:
        with open(DATA, encoding='utf-8') as f: return json.load(f)
    except FileNotFoundError: return {}
class Camp(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=HERE, **k)
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def log_message(self, *a): pass
    def send_head(self):
        # films need to be handed out in pieces, or nobody can jump to a moment in them
        rng = self.headers.get('Range', ''); path = self.translate_path(self.path)
        if not rng.startswith('bytes=') or not os.path.isfile(path): return super().send_head()
        size = os.path.getsize(path); a, _, b = rng[6:].split(',')[0].partition('-')
        try: start, end = (int(a), min(int(b), size - 1) if b else size - 1) if a else (max(0, size - int(b)), size - 1)
        except ValueError: return super().send_head()
        if start > end: self.send_error(416); return None
        with open(path, 'rb') as f: f.seek(start); part = f.read(end - start + 1)
        self.send_response(206); self.send_header('Content-Type', self.guess_type(path)); self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Range', f'bytes {start}-{end}/{size}'); self.send_header('Content-Length', str(len(part))); self.end_headers()
        return io.BytesIO(part)
    def do_POST(self):
        # only this page may write, and only orders: the page asks for JSON, which another site cannot send unasked
        host = self.headers.get('Host', '')
        if self.path != '/orders' or self.headers.get('Content-Type') != 'application/json' or self.headers.get('Origin') not in (None, 'http://' + host): return self.send_error(403)
        size = int(self.headers.get('Content-Length') or 0)
        if not 0 < size < 20000: return self.send_error(413)
        try: o = json.loads(self.rfile.read(size)); key = str(o.pop('id'))[:40]
        except Exception: return self.send_error(400)
        with LOCK:
            d = read(); d[key] = o; os.makedirs(os.path.dirname(DATA), exist_ok=True)
            fd, tmp = tempfile.mkstemp(dir=os.path.dirname(DATA))
            with os.fdopen(fd, 'w', encoding='utf-8') as f: json.dump(d, f, ensure_ascii=False, indent=1)
            os.replace(tmp, DATA)
        self.send_response(204); self.end_headers()
if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    try: server = http.server.ThreadingHTTPServer(('127.0.0.1', port), Camp)
    except OSError: sys.exit(f'Port {port} is taken. Try: python3 serve.py {port + 1}')
    print(f'The camp is open: http://localhost:{port}', flush=True); server.serve_forever()
