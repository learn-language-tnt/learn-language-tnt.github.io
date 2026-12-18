#!/usr/bin/env python3
"""Local companion for Boricua 西语.

Run on your own computer:   pip install edge-tts yt-dlp   then   python local/server.py
Open http://localhost:8787

It serves the site and adds what a static page cannot do:
  /api/tts    neural speech (Edge voices, Puerto Rican accent), cached as audio/<key>.mp3
  /api/ai     asks the AI client on this machine: Claude Code, Codex or Gemini CLI (uses that client's own login)
  /api/yt     downloads the captions of a YouTube video with yt-dlp; /api/ytsearch searches YouTube
  /api/state  keeps your learning record in local/state*.json, one file per course
  /api/gloss  explains every word of a video transcript in the background; results stay in local/gloss/
It listens on 127.0.0.1 only.
"""
import asyncio, hashlib, json, os, re, shutil, subprocess, sys, threading, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AUDIO = ROOT / 'audio'
STATE = ROOT / 'local' / 'state.json'
PORT = int(os.environ.get('BORICUA_PORT', '8787'))
AI_CMD = os.environ.get('BORICUA_AI_CMD', 'claude')
AI_MODEL = os.environ.get('BORICUA_AI_MODEL', 'haiku')  # the cheapest Claude model
GEMINI_CMD = os.environ.get('BORICUA_GEMINI_CMD', 'gemini')
CODEX_CMD = os.environ.get('BORICUA_CODEX_CMD', 'codex')
CODEX_MODEL = os.environ.get('BORICUA_CODEX_MODEL', '')  # empty: whatever your Codex config uses
GEMINI_MODEL = os.environ.get('BORICUA_GEMINI_MODEL', 'flash-lite')  # the cheapest Gemini model
VOICES = {'f': 'es-PR-KarinaNeural', 'm': 'es-PR-VictorNeural'}
VOICE_RE = re.compile(r'[a-z]{2,3}-[A-Za-z]{2,4}(-[A-Za-z]+)?-\w+Neural')  # e.g. pl-PL-ZofiaNeural
lock = threading.Lock()
key_locks = {}  # one generation at a time per sentence: browsers often request the same audio twice
tts_slots = threading.Semaphore(4)

try:
    import edge_tts
except ImportError:
    edge_tts = None
try:
    import yt_dlp
except ImportError:
    yt_dlp = None


def state_file(course):
    """The first course keeps the original file name; every other course gets its own."""
    if course in ('', 'spanish-example'):
        return STATE
    if not re.fullmatch(r'[\w-]{1,40}', course):
        raise RuntimeError('课程编号不对')
    return STATE.with_name(f'state-{course}.json')


def tts_key(voice, text):
    return hashlib.sha1(f'{voice}|{text}'.encode('utf-8')).hexdigest()[:16]


def tts(voice, text):
    """Return the mp3 path for this sentence, generating it once."""
    AUDIO.mkdir(exist_ok=True)
    path = AUDIO / f'{tts_key(voice, text)}.mp3'
    with lock:
        klock = key_locks.setdefault(path.name, threading.Lock())
    with klock:
        if path.exists() and path.stat().st_size > 0:
            return path
        with tts_slots:
            try:
                return synth(voice, text, path)
            except Exception:
                return synth(voice, text, path)  # the speech service drops a request now and then: try once more


def synth(voice, text, path):
    key = os.environ.get('OPENAI_API_KEY')
    if key and os.environ.get('BORICUA_TTS') == 'openai':
        body = json.dumps({'model': 'gpt-4o-mini-tts', 'voice': 'ash' if voice == 'm' or re.search(r'(Victor|Marek|Henri|Conrad|Diego|Antonio|Dmitry|Ostap|Antonin|Maarten|Mattias|Ahmet|Nestoras|Ardi|NamMinh|Guy|InJoon|Jorge)Neural$', voice) else 'coral', 'input': text,
                           'instructions': 'Speak naturally in the language of the text, at a conversational pace.'}).encode()
        req = urllib.request.Request('https://api.openai.com/v1/audio/speech', data=body,
                                     headers={'Authorization': f'Bearer {key}', 'Content-Type': 'application/json'})
        with urllib.request.urlopen(req, timeout=60) as r:
            path.write_bytes(r.read())
    else:
        if not edge_tts:
            raise RuntimeError('没有安装 edge-tts。运行：pip install edge-tts')
        tmp = path.with_suffix('.part')
        try:
            asyncio.run(edge_tts.Communicate(text, voice if VOICE_RE.fullmatch(voice) else VOICES.get(voice, VOICES['f'])).save(str(tmp)))
            if not tmp.exists() or tmp.stat().st_size == 0:
                raise RuntimeError('语音服务没有返回音频')
        except Exception:
            tmp.unlink(missing_ok=True)
            raise
        tmp.replace(path)
    with lock:
        keys = sorted(p.stem for p in AUDIO.glob('*.mp3'))
        (AUDIO / 'index.json').write_text(json.dumps(keys))
    return path


def backends():
    return {'claude': bool(shutil.which(AI_CMD)), 'codex': bool(shutil.which(CODEX_CMD)), 'gemini': bool(shutil.which(GEMINI_CMD))}


def ask_ai(system, prompt, backend=None):
    """Ask the AI client installed on this machine. It runs as a one-off command and uses that client's own login."""
    have = backends()
    if backend not in have or not have[backend]:
        backend = next((b for b in have if have[b]), None)
    if not backend:
        raise RuntimeError('这台电脑上没有找到 claude、codex 或 gemini 命令。请先安装并登录其中一个。')
    if backend == 'codex':  # the answer is taken from the file Codex writes its last message to
        out = ROOT / 'local' / f'codex-{threading.get_ident()}.tmp'
        cmd = [shutil.which(CODEX_CMD), 'exec', '-s', 'read-only', '--skip-git-repo-check', '--ephemeral', '--color', 'never', '-o', str(out)]
        if CODEX_MODEL:
            cmd += ['-m', CODEX_MODEL]
        try:
            r = subprocess.run(cmd + ['-'], input=f'{system}\n\n{prompt}\n\n只输出要求的内容，不要运行任何命令，不要读写文件。', capture_output=True, text=True,
                               encoding='utf-8', timeout=900, cwd=str(ROOT / 'local'))
            text = out.read_text('utf-8').strip() if out.exists() else ''
        finally:
            out.unlink(missing_ok=True)
        if not text:
            why = (r.stderr or r.stdout or '').strip()
            if re.search(r'401|unauthorized|not logged in|login', why, re.I):
                raise RuntimeError('Codex 没有登录或登录过期了。在终端运行 codex login，然后回到这里再点一次。')
            raise RuntimeError('Codex 报错：' + (why[-300:] or '没有返回内容'))
        return text
    if backend == 'gemini':
        cmd = [shutil.which(GEMINI_CMD), '-m', GEMINI_MODEL, '-o', 'text', '--approval-mode', 'plan', '--skip-trust',
               '-p', '严格按照上面的要求作答，只输出要求的内容。']
        r = subprocess.run(cmd, input=f'{system}\n\n{prompt}', capture_output=True, text=True, encoding='utf-8',
                           timeout=900, cwd=str(ROOT / 'local'))
        if r.returncode != 0 or not r.stdout.strip():
            raise RuntimeError((r.stderr or r.stdout or 'Gemini 没有返回内容').strip()[-400:])
        return r.stdout.strip()
    cmd = [shutil.which(AI_CMD), '-p', '--system-prompt', system, '--tools', '', '--output-format', 'json', '--model', AI_MODEL,
           '--no-session-persistence', '--disable-slash-commands', '--strict-mcp-config']
    r = subprocess.run(cmd, input=prompt, capture_output=True, text=True, encoding='utf-8', timeout=900, cwd=str(ROOT / 'local'))
    try:
        out = json.loads(r.stdout)
    except ValueError:
        if r.returncode != 0:
            raise RuntimeError((r.stderr or r.stdout or 'Claude 没有返回内容').strip()[:400])
        return r.stdout.strip()
    if r.returncode != 0 or out.get('is_error'):  # the reason is in "result", e.g. not logged in or a usage limit
        why = str(out.get('result') or out.get('subtype') or r.stderr or '没有说明原因').strip()
        if re.search(r'401|authenticat|expired|/login|not logged in', why, re.I):
            raise RuntimeError('Claude Code 的登录过期了。在终端运行 claude，输入 /login 重新登录，然后回到这里再点一次。不用重启本地服务。')
        raise RuntimeError('Claude Code 报错：' + why[:300])
    return out.get('result', '')


GLOSS = ROOT / 'local' / 'gloss'
GLOSS_CHUNK = max(1, int(os.environ.get('BORICUA_GLOSS_CHUNK', '5')))  # transcript lines per request; four requests run at a time
TUTOR = '你是一位教中国学生西班牙语（波多黎各/拉美用法）的老师。学生懂基础语法，词汇量小，母语中文，英语流利。回答简短、具体、口语化，用简体中文解释。'
jobs = {}


def gloss_path(vid):
    if not re.fullmatch(r'[\w-]{5,20}', vid or ''):
        raise RuntimeError('视频编号不对')
    return GLOSS / f'{vid}.json'


def gloss_status(vid):
    path, job = gloss_path(vid), jobs.get(vid)
    out = {'status': 'none'}
    if job:
        out = {k: job[k] for k in ('status', 'done', 'total', 'error', 'model')}
        out['elapsed'] = int((job.get('ended') or time.time()) - job['started'])
    if path.exists():
        out['result'] = json.loads(path.read_text('utf-8'))
        if not job:
            out['status'] = 'done'
    return out


def gloss_start(body):
    """Explain a transcript in a background thread, so closing the page does not lose the work."""
    vid, path = body.get('id'), gloss_path(body.get('id'))
    with lock:
        if jobs.get(vid, {}).get('status') == 'running':
            return
        lines = [(int(i), str(t)) for i, t in body.get('lines', [])]
        size = GLOSS_CHUNK
        parts = [(lines[max(0, k - 2):k], lines[k:k + size]) for k in range(0, len(lines), size)]  # two earlier lines go along as context
        have = backends()
        backend = body.get('backend') if have.get(body.get('backend')) else next((b for b in have if have[b]), None)
        job = jobs[vid] = {'status': 'running', 'done': 0, 'total': len(parts), 'error': None, 'started': time.time(),
                           'model': f'{backend} · {GEMINI_MODEL if backend == "gemini" else CODEX_MODEL or "默认" if backend == "codex" else AI_MODEL}'}
    res = json.loads(path.read_text('utf-8')) if path.exists() else {'lines': {}}
    res.setdefault('lines', {})

    lang, tutor = str(body.get('lang') or '西班牙语')[:20], str(body.get('tutor') or TUTOR)[:600]

    def one(before, part):
        note = '' if body.get('manual') else '字幕是自动识别的，没有标点，个别词可能识别错。'
        prompt = (f'这是{lang} YouTube 视频《{body.get("title", "")}》字幕里连续的几行，一句话常被切成几行。{note}\n'
                  + (('前文（只作上下文，不用解释）：\n' + '\n'.join(t for _, t in before) + '\n\n') if before else '')
                  + '要解释的行（行首是行号）：\n' + '\n'.join(f'{i}: {t}' for i, t in part)
                  + '\n\n只输出 JSON：{"lines":{"行号":{"zh":"这一行的中文意思，口语化，可以是半句",'
                    '"ph":{"这一行里的短语、固定搭配、动词短语或成块的表达（按原文小写，至少两个词）":"它作为整体的意思"},'
                    '"key":["这一行最值得学的 1-3 个词形（小写）"],'
                    '"w":{"这一行每一个词形（小写）":["原形（名词带冠词）","在这里的中文意思（动词注明时态人称）"]}}}}\n'
                    '每一行都要有。ph 只划学生单看每个词猜不出整体意思、或者值得整块记住的表达（习语、动词短语、固定搭配、句型，每行 0-3 个）；'
                    '像“en tren”“estamos en”这种逐词就能懂的普通组合不要划，没有就给空对象。'
                    'w 要覆盖这一行出现的每一个词形，一个都不要漏；如果一个词属于某个短语，它的意思按它在短语里的作用写。')
        j = None
        for _ in range(2):  # a reply that is cut off or malformed gets one more try
            m = re.search(r'\{.*\}', ask_ai(tutor, prompt, backend), re.S)
            try:
                j = json.loads(m.group(0))
                break
            except Exception:
                continue
        if not isinstance(j, dict) or not isinstance(j.get('lines'), dict):
            raise RuntimeError(f'第 {part[0][0]}-{part[-1][0]} 行 AI 返回的内容不完整')
        with lock:
            want = {str(i) for i, _ in part}
            res['lines'].update({str(k): v for k, v in j['lines'].items() if str(k) in want and isinstance(v, dict) and v.get('zh')})
            GLOSS.mkdir(exist_ok=True)
            tmp = path.with_suffix('.tmp')
            tmp.write_text(json.dumps(res, ensure_ascii=False), 'utf-8')
            tmp.replace(path)
            job['done'] += 1

    def run():
        with ThreadPoolExecutor(4) as pool:
            for f in [pool.submit(one, *p) for p in parts]:
                try:
                    f.result()
                except Exception as e:
                    job['error'] = str(e)[:400]
        job['ended'] = time.time()
        job['status'] = 'error' if job['error'] else 'done'
        print(f'字幕词义 {vid}: {job["status"]}，用时 {int(job["ended"] - job["started"])} 秒，{job["model"]}', flush=True)

    threading.Thread(target=run, daemon=True).start()


def segment(data):
    """Turn YouTube json3 captions into listenable lines with start/end times."""
    words = []  # (start_seconds, token)
    for ev in data.get('events', []):
        t0 = ev.get('tStartMs', 0)
        for seg in ev.get('segs') or []:
            txt = seg.get('utf8', '').replace('\n', ' ')
            for w in txt.split():
                if not re.fullmatch(r'\[.*\]', w):
                    words.append(((t0 + seg.get('tOffsetMs', 0)) / 1000, w))
    lines, cur = [], []
    for t, w in words:  # cut into listenable chunks: sentence end, a pause, or 14 words
        if cur and (len(cur) >= 14 or t - cur[-1][0] > 1.6 or (len(cur) >= 5 and re.search(r'[.!?]$', cur[-1][1]))):
            lines.append(cur); cur = []
        cur.append((t, w))
    if cur:
        lines.append(cur)
    segs = [{'t': round(l[0][0], 2), 'text': ' '.join(w for _, w in l)} for l in lines]
    for i, s in enumerate(segs):
        s['e'] = segs[i + 1]['t'] if i + 1 < len(segs) else round(s['t'] + 6, 2)
    return segs


def yt_opts(**extra):
    if not yt_dlp:
        raise RuntimeError('没有安装 yt-dlp。运行：pip install yt-dlp')
    opts = {'quiet': True, 'skip_download': True, 'no_warnings': True, **extra}
    browser = os.environ.get('BORICUA_COOKIES_FROM')  # e.g. chrome, safari, firefox
    if browser:
        opts['cookiesfrombrowser'] = (browser,)
    return opts


def yt_search(query, n):
    """Search YouTube without an API key; returns light entries the page can show and the AI can rank."""
    with yt_dlp.YoutubeDL(yt_opts(extract_flat=True)) as ydl:
        info = ydl.extract_info(f'ytsearch{max(1, min(n, 15))}:{query}', download=False)
    return [{'id': e.get('id'), 'title': e.get('title'), 'channel': e.get('channel') or e.get('uploader'), 'duration': e.get('duration')}
            for e in (info.get('entries') or []) if e and e.get('id') and e.get('title')]


def yt_transcript(url, code='es'):
    code = code if re.fullmatch(r'[a-z]{2,3}', code or '') else 'es'
    opts = yt_opts()
    with yt_dlp.YoutubeDL(opts) as ydl:
        info = ydl.extract_info(url, download=False)
        tracks, manual = None, False
        for source, is_manual in ((info.get('subtitles') or {}, True), (info.get('automatic_captions') or {}, False)):
            for lang in sorted(source, key=lambda l: (l != code, not l.startswith(code))):
                if lang.startswith(code) and 'orig' not in lang or lang == f'{code}-orig':
                    tracks, manual = source[lang], is_manual
                    break
            if tracks:
                break
        if not tracks:
            raise RuntimeError(f'这个视频没有这门语言（{code}）的字幕')
        fmt = next((t for t in tracks if t.get('ext') == 'json3'), None)
        if not fmt:
            raise RuntimeError('字幕格式不支持')
        data = json.loads(ydl.urlopen(fmt['url']).read().decode('utf-8'))
    segs = segment(data)
    return {'id': info.get('id'), 'title': info.get('title'), 'channel': info.get('uploader') or info.get('channel'),
            'duration': info.get('duration'), 'manual': manual, 'segs': segs}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def log_message(self, fmt, *args):
        if args and '/api/' in str(args[0]):
            sys.stderr.write('%s\n' % (fmt % args))

    def send_json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def local_only(self):
        host = (self.headers.get('Host') or '').split(':')[0]
        origin = self.headers.get('Origin')
        ok = host in ('localhost', '127.0.0.1') and (not origin or re.match(r'^http://(localhost|127\.0\.0\.1)(:\d+)?$', origin))
        if not ok:
            self.send_json({'error': 'local only'}, 403)
        return ok

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(u.query)
        if not u.path.startswith('/api/'):
            if u.path.startswith('/local/'):
                return self.send_error(404)
            return super().do_GET()
        if not self.local_only():
            return
        try:
            if u.path == '/api/ping':
                return self.send_json({'ok': True, 'tts': bool(edge_tts) or os.environ.get('BORICUA_TTS') == 'openai',
                                       'ai': any(backends().values()), 'backends': backends(), 'models': {'claude': AI_MODEL, 'codex': CODEX_MODEL or '默认', 'gemini': GEMINI_MODEL}, 'yt': bool(yt_dlp)})
            if u.path == '/api/tts':
                path = tts(q.get('voice', ['f'])[0], q['text'][0][:600])
                data = path.read_bytes()
                self.send_response(200)
                self.send_header('Content-Type', 'audio/mpeg')
                self.send_header('Content-Length', str(len(data)))
                self.end_headers()
                return self.wfile.write(data)
            if u.path == '/api/yt':
                return self.send_json(yt_transcript(q['url'][0], q.get('lang', ['es'])[0]))
            if u.path == '/api/ytsearch':
                return self.send_json({'items': yt_search(q['q'][0][:200], int(q.get('n', ['8'])[0]))})
            if u.path == '/api/gloss':
                return self.send_json(gloss_status(q['id'][0]))
            if u.path == '/api/state':
                f = state_file(q.get('c', [''])[0])
                return self.send_json(json.loads(f.read_text('utf-8')) if f.exists() else {})
            self.send_json({'error': 'not found'}, 404)
        except Exception as e:  # report the reason to the page instead of dropping the connection
            self.send_json({'error': str(e)[:500]}, 500)

    def do_POST(self):
        if not self.local_only():
            return
        try:
            body = json.loads(self.rfile.read(int(self.headers.get('Content-Length', '0'))) or b'{}')
            u = urllib.parse.urlparse(self.path)
            if u.path == '/api/ai':
                return self.send_json({'text': ask_ai(body.get('system', ''), body.get('prompt', ''), body.get('backend'))})
            if u.path == '/api/gloss':
                gloss_start(body)
                return self.send_json(gloss_status(body.get('id')))
            if u.path == '/api/state':
                f = state_file(urllib.parse.parse_qs(u.query).get('c', [''])[0])
                with lock:
                    tmp = f.with_suffix('.tmp')
                    tmp.write_text(json.dumps(body, ensure_ascii=False), 'utf-8')
                    tmp.replace(f)
                return self.send_json({'ok': True})
            self.send_json({'error': 'not found'}, 404)
        except Exception as e:
            self.send_json({'error': str(e)[:500]}, 500)


if __name__ == '__main__':
    print(f'Boricua 西语  →  http://localhost:{PORT}')
    print(f'  语音合成: {"edge-tts" if edge_tts else "未安装 (pip install edge-tts)"}')
    print(f'  本机 AI : {" / ".join(b for b, ok in backends().items() if ok) or "未找到 claude、codex 或 gemini"}')
    print(f'  YouTube : {"yt-dlp" if yt_dlp else "未安装 (pip install yt-dlp)"}')
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
