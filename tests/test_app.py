import random
from fastapi.testclient import TestClient
from app.config import Settings
from app.main import create_app
from app.learning import generate, adapt, placement, OPS

def test_learning():
    rng=random.Random(12)
    for op in OPS:
        for level in range(1,6):
            for _ in range(30):
                a,b,c=generate(op,level,rng)
                assert c=={'add':a+b,'sub':a-b,'mul':a*b,'div':a//b}[op]
                assert c>=0
                if op=='div': assert b>0 and a%b==0
    assert adapt(2,'1110',True)==(3,'')
    assert adapt(3,'1000',False)==(2,'')
    assert adapt(5,'1111',True)==(5,'')
    assert placement([(1,True),(3,True),(5,False)])==4
    assert placement([(1,False),(3,True),(5,True)])==1

def solve(expression):
    a,op,b=expression.split();a=int(a);b=int(b)
    return {'+':a+b,'−':a-b,'×':a*b,'÷':a//b}[op]

def verified_registration(c, name, email, password, secret):
    from itsdangerous import URLSafeTimedSerializer
    p=c.post('/api/register',json={'name':name,'email':email,'password':password})
    assert p.status_code==200
    # Capture user ID in the mocked mail sender via app test state.
    uid=c.app.state.sent[-1]
    token=URLSafeTimedSerializer(secret,salt='email-v1').dumps({'id':uid,'email':email})
    assert c.get('/verify',params={'token':token},follow_redirects=False).headers['location']=='/?verify=ok'
    assert not c.get('/api/me').json()['verification_required']

def test_full_flow(tmp_path,monkeypatch):
    import app.main as module
    sent=[]
    monkeypatch.setattr(module,'send_verification',lambda settings,user:sent.append(user.id))
    monkeypatch.setattr(module,'now',lambda:1000000)
    settings=Settings(database_url=f'sqlite:///{tmp_path}/test.db',production=False,secret_key='x'*40,resend_api_key='test',email_from='test@example.com')
    app=create_app(settings)
    app.state.sent=sent
    with TestClient(app) as c:
        assert c.get('/health').json()=={'status':'ok'}
        assert c.get('/api/me').status_code==401
        verified_registration(c,'Саша','sasha@example.com','correct horse',settings.secret_key)
        assert c.post('/api/next',json={'mode':'train'}).status_code==409
        for i in range(12):
            q=c.post('/api/next',json={'mode':'diagnostic'}).json()
            assert 'expected' not in q
            assert q==c.post('/api/next',json={'mode':'diagnostic'}).json()
            r=c.post('/api/answer',json={'id':q['id'],'answer':solve(q['expression'])}).json()
            assert r['correct'] is None
            assert r['finished']==(i==11)
            if i<11: assert r['profile']['correct'] is None
            assert c.post('/api/answer',json={'id':q['id'],'answer':0}).status_code==409
        assert r['profile']['level']==5
        for i in range(5):
            q=c.post('/api/next',json={'mode':'train','op':'add'}).json()
            r=c.post('/api/answer',json={'id':q['id'],'answer':-1}).json()
            assert r['correct'] is False
        assert r['level_after']==4
        for i in range(5):
            q=c.post('/api/next',json={'mode':'train','op':'add'}).json()
            r=c.post('/api/answer',json={'id':q['id'],'answer':solve(q['expression'])}).json()
        assert r['level_after']==5
        q=c.post('/api/next',json={'mode':'train','op':'mul'}).json()
        assert c.post('/api/logout',json={}).status_code==200
        assert c.post('/api/login',json={'email':'sasha@example.com','password':'wrong'}).status_code==401
        verified_registration(c,'Боб','bob@example.com','correct horse',settings.secret_key)
        assert c.post('/api/answer',json={'id':q['id'],'answer':0}).status_code==404
        assert c.post('/api/logout',json={}).status_code==200
        assert c.post('/api/login',json={'email':'SASHA@example.com','password':'correct horse'}).status_code==200
        assert c.get('/api/me').json()['attempts']==22
        assert len(c.get('/api/history').json())==22
        assert c.post('/api/next',json={'mode':'train','op':'mul'}).json()==q
        assert c.post('/api/logout',json={},headers={'origin':'https://evil.example'}).status_code==403
    with TestClient(create_app(settings)) as c:
        assert c.post('/api/login',json={'email':'sasha@example.com','password':'correct horse'}).status_code==200
        assert c.get('/api/me').json()['attempts']==22

def test_verification(tmp_path,monkeypatch):
    from itsdangerous import URLSafeTimedSerializer
    import app.main as module
    sent=[]
    monkeypatch.setattr(module,'send_verification',lambda settings,user:sent.append(user.id))
    settings=Settings(database_url=f'sqlite:///{tmp_path}/email.db',production=False,secret_key='x'*40,resend_api_key='test',email_from='test@example.com')
    with TestClient(create_app(settings)) as c:
        p=c.post('/api/register',json={'name':'Тест','email':'test@example.com','password':'12345678'}).json()['profile']
        assert p['verification_required'] and len(sent)==1
        assert c.post('/api/next',json={'mode':'diagnostic'}).status_code==403
        token=URLSafeTimedSerializer(settings.secret_key,salt='email-v1').dumps({'id':sent[0],'email':'test@example.com'})
        assert c.get('/verify',params={'token':token},follow_redirects=False).headers['location']=='/?verify=ok'
        assert not c.get('/api/me').json()['verification_required']
        assert c.post('/api/next',json={'mode':'diagnostic'}).status_code==200


def test_mandatory_email_without_provider(tmp_path):
    import pytest
    settings=Settings(database_url=f'sqlite:///{tmp_path}/no-mail.db',production=False,resend_api_key='',email_from='')
    with TestClient(create_app(settings)) as c:
        assert c.post('/api/register',json={'name':'Тест','email':'test@example.com','password':'12345678'}).status_code==503
    with pytest.raises(RuntimeError,match='mandatory email'):
        create_app(Settings(database_url='postgresql://test:test@localhost/test',production=True,secret_key='x'*40,resend_api_key='',email_from=''))


def test_timer(tmp_path,monkeypatch):
    import app.main as module
    clock=[1000000]; sent=[]
    monkeypatch.setattr(module,'now',lambda:clock[0])
    monkeypatch.setattr(module,'send_verification',lambda settings,user:sent.append(user.id))
    settings=Settings(database_url=f'sqlite:///{tmp_path}/timer.db',production=False,secret_key='x'*40,resend_api_key='test',email_from='test@example.com')
    app=create_app(settings);app.state.sent=sent
    with TestClient(app) as c:
        verified_registration(c,'Тест','test@example.com','12345678',settings.secret_key)
        q=c.post('/api/next',json={'mode':'diagnostic'}).json()
        assert q['time_limit']==20 and q['remaining_seconds']==20
        assert c.post('/api/answer',json={'id':q['id'],'answer':None}).status_code==409
        clock[0]+=10
        resumed=c.post('/api/next',json={'mode':'diagnostic'}).json()
        assert resumed['id']==q['id'] and resumed['remaining_seconds']==10 and resumed['deadline']==q['deadline']
        clock[0]+=10
        # Correct arithmetic sent at the deadline must still count as missed.
        r=c.post('/api/answer',json={'id':q['id'],'answer':solve(q['expression'])}).json()
        assert r['timed_out'] and r['profile']['diagnostic_count']==1
        assert c.post('/api/answer',json={'id':q['id'],'answer':None}).status_code==409
        for i in range(11):
            q=c.post('/api/next',json={'mode':'diagnostic'}).json()
            r=c.post('/api/answer',json={'id':q['id'],'answer':solve(q['expression'])}).json()
        assert r['finished'] and r['profile']['correct']==11
        q=c.post('/api/next',json={'mode':'train','op':'mul'}).json()
        assert q['time_limit']==60
        assert c.post('/api/next',json={'mode':'train','op':'add'}).json()['id']==q['id']
        clock[0]+=60
        r=c.post('/api/answer',json={'id':q['id'],'answer':None}).json()
        assert r['timed_out'] and r['correct'] is False
        rows=c.get('/api/history').json()
        assert any(row['timed_out'] and row['answer'] is None for row in rows)
