import hashlib, os, re, secrets, json
from flask import Flask, request, abort, jsonify, g
from werkzeug.security import generate_password_hash, check_password_hash
from flask_limiter import Limiter
from werkzeug.middleware.proxy_fix import ProxyFix
import psycopg
from psycopg.types.json import Jsonb

app=Flask(__name__,static_folder=None)
app.config['MAX_CONTENT_LENGTH']=1024*1024
app.wsgi_app=ProxyFix(app.wsgi_app,x_for=1)
limit=Limiter(lambda:request.remote_addr,app=app,storage_uri="memory://")
def connect():
    return psycopg.connect(os.environ['DATABASE_URL'],connect_timeout=8)
with connect() as db:
    db.execute("""CREATE SCHEMA IF NOT EXISTS interngenie;
    CREATE TABLE IF NOT EXISTS interngenie.accounts(
      id bigserial PRIMARY KEY, username text UNIQUE NOT NULL, password_hash text NOT NULL,
      profile jsonb NOT NULL DEFAULT '{}', revision bigint NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS interngenie.sessions(
      digest text PRIMARY KEY, uid bigint REFERENCES interngenie.accounts(id) ON DELETE CASCADE,
      expires timestamptz NOT NULL DEFAULT (now()+interval '7 days'));""")

@app.after_request
def security(r):
    r.headers['Cache-Control']='no-store'
    if request.headers.get('Origin')==os.environ.get('FRONTEND_ORIGIN'):
        r.headers['Access-Control-Allow-Origin']=request.headers.get('Origin','')
        r.headers['Access-Control-Allow-Headers']='Authorization, Content-Type'
        r.headers['Access-Control-Allow-Methods']='POST, GET, OPTIONS'
        r.headers['Vary']='Origin'
    return r

@app.get('/health')
def health(): return {'ok':True}
def digest(t):return hashlib.sha256(t.encode()).hexdigest()
@app.post('/<action>')
@limit.limit('8/minute')
def account(action):
    if action not in ('signup','login'): abort(404)
    data=request.get_json()
    u=str(data.get('username','')).strip().lower()
    pw=data.get('password','')
    if not re.fullmatch('[a-z0-9_.-]{3,40}',u) or not isinstance(pw,str) or not 12<=len(pw)<=128: abort(400)
    with connect() as db:
        if action=='signup':
            row=db.execute('INSERT INTO interngenie.accounts(username,password_hash) VALUES(%s,%s) ON CONFLICT DO NOTHING RETURNING id',(u,generate_password_hash(pw))).fetchone()
            if not row:abort(409)
        else:
            row=db.execute('SELECT id,password_hash FROM interngenie.accounts WHERE username=%s',(u,)).fetchone()
            if not row or not check_password_hash(row[1],pw):abort(401)
        token=secrets.token_urlsafe(40)
        db.execute('DELETE FROM interngenie.sessions WHERE expires<=now()')
        db.execute('INSERT INTO interngenie.sessions(digest,uid) VALUES (%s,%s)',(digest(token),row[0]))
        return dict(token=token)
@app.route('/profile',methods=['GET','POST'])
@app.post('/logout')
@limit.limit('120/minute')
def profile():
    key=digest(request.headers.get('Authorization','').removeprefix('Bearer '))
    with connect() as db:
        uid=db.execute('SELECT uid FROM interngenie.sessions WHERE digest=%s AND expires>now()',(key,)).fetchone()
        if not uid:abort(401)
        if request.path=='/logout':
            db.execute('DELETE FROM interngenie.sessions WHERE digest=%s',(key,))
            return dict(ok=True)
        if request.method=='POST':
            d=request.get_json()
            if not isinstance(d.get('profile'),dict) or type(d.get('revision'))!=int:abort(400)
            row=db.execute('UPDATE interngenie.accounts SET profile=%s,revision=revision+1 WHERE id=%s AND revision=%s RETURNING revision',(Jsonb(d['profile']),uid[0],d['revision'])).fetchone()
            if not row:abort(409)
            return dict(revision=row[0])
        row=db.execute('SELECT username,profile,revision FROM interngenie.accounts WHERE id=%s',uid).fetchone()
        return dict(username=row[0],profile=row[1],revision=row[2])
