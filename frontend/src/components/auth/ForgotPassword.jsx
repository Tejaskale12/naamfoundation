import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, Mail, Send } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

const LABEL = 'mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600';
const LINK = 'inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-naam-green hover:underline disabled:text-slate-400 disabled:no-underline sm:min-h-0';
const SUBMIT = 'btn-primary min-h-[44px] w-full';
const WAIT = 60; // seconds until the OTP can be sent again

// 'email' > 'code' > 'password'. Who cannot open the email goes 'ask' > 'adminCode' > 'password'.
const TITLES = {
  email: ['Forgot Password', 'Enter your email ID. We will send a 6-digit OTP to it.'],
  code: ['Enter OTP', 'Type the 6-digit OTP from your email. It works for 10 minutes.'],
  ask: ['Ask Your Admin', 'Send a request to your admin. The admin gives you a 6-digit code by phone.'],
  adminCode: ['Enter Code', 'Type the 6-digit code from your admin. It works for 30 minutes.'],
  password: ['Set a New Password', 'Choose a new password with at least 8 characters.'],
};

function Field({ id, label, icon: Icon, children, ...input }) {
  return (
    <div>
      <label htmlFor={id} className={LABEL}>{label}</label>
      <div className="relative">
        <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        {/* 16px letters on phones, or an iPhone zooms the page */}
        <input id={id} required {...input} className={`input-field pl-9 text-base sm:text-sm ${children ? 'pr-10' : ''}`} />
        {children}
      </div>
    </div>
  );
}

export default function ForgotPassword({ startLogin, onBack }) {
  const { addToast } = useApp();
  const [step, setStep] = useState('email');
  const [login, setLogin] = useState(startLogin);
  const [code, setCode] = useState('');
  const [ticket, setTicket] = useState(''); // the server gives it for the right code, and it allows one new password
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [show, setShow] = useState(false);
  const [asked, setAsked] = useState(false);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (!wait) return undefined;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const goTo = (next) => { setStep(next); setProblem(''); setCode(''); };

  const run = async (action) => {
    setBusy(true);
    setProblem('');
    try {
      await action();
    } catch (error) {
      setProblem(error.message);
    }
    setBusy(false);
  };

  const sendOtp = () => run(async () => {
    await api.post('/auth/forgot/email', { email: login });
    setWait(WAIT);
    goTo('code');
  });

  const askAdmin = () => run(async () => {
    await api.post('/auth/forgot', { login });
    setAsked(true);
    goTo('adminCode');
  });

  const verify = () => run(async () => {
    const result = await api.post('/auth/forgot/verify', { login, code });
    setTicket(result.ticket);
    goTo('password');
  });

  const savePassword = () => {
    if (password !== repeat) {
      setProblem('The two new passwords are not the same');
      return;
    }
    run(async () => {
      await api.post('/auth/forgot/password', { ticket, new_password: password });
      addToast('success', 'Password Changed', 'Sign in with your new password.');
      onBack(login);
    });
  };

  const submit = { email: sendOtp, code: verify, ask: askAdmin, adminCode: verify, password: savePassword }[step];
  const [title, info] = TITLES[step];
  const loginField = (
    <Field id="forgot-login" label="Email or Mobile Number" icon={Mail} type="text" autoComplete="username" maxLength={150} value={login} onChange={(e) => setLogin(e.target.value)} />
  );
  const codeField = (label) => (
    <Field id="forgot-code" label={label} icon={KeyRound} type="text" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" title="6 digits" maxLength={6} autoFocus
      value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
  );

  return (
    <div className="card-surface p-6 sm:p-8">
      <h2 className="text-xl font-extrabold tracking-tight text-slate-900">{title}</h2>
      <p className="mt-1 text-xs text-slate-500 sm:text-sm">{info}</p>
      {step === 'code' && (
        <p role="status" className="mt-4 break-words rounded-xl border border-emerald-200 bg-naam-green-soft p-3 text-sm text-naam-green">
          If <strong>{login}</strong> has an account, the OTP is in that mailbox now. Look in Spam too.
        </p>
      )}
      {step === 'adminCode' && asked && (
        <p role="status" className="mt-4 rounded-xl border border-emerald-200 bg-naam-green-soft p-3 text-sm text-naam-green">
          If this account exists, your admin can now see your request. Call your admin to get the code, and keep this page open.
        </p>
      )}

      <form key={step} onSubmit={(event) => { event.preventDefault(); submit(); }} className="mt-6 space-y-4">
        {step === 'email' && (
          <Field id="forgot-login" label="Email ID" icon={Mail} type="email" autoComplete="email" maxLength={150} value={login} onChange={(e) => setLogin(e.target.value)} />
        )}
        {step === 'code' && codeField('6-Digit OTP')}
        {step === 'ask' && loginField}
        {step === 'adminCode' && <>{loginField}{codeField('6-Digit Code')}</>}
        {step === 'password' && (
          <>
            <Field id="forgot-new" label="New Password" icon={Lock} type={show ? 'text' : 'password'} autoComplete="new-password" minLength={8} maxLength={72} autoFocus value={password} onChange={(e) => setPassword(e.target.value)}>
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}
                className="absolute right-0 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-slate-400 hover:text-slate-700">
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </Field>
            <Field id="forgot-repeat" label="Repeat New Password" icon={Lock} type={show ? 'text' : 'password'} autoComplete="new-password" minLength={8} maxLength={72} value={repeat} onChange={(e) => setRepeat(e.target.value)} />
          </>
        )}
        {problem && <p role="alert" className="text-sm font-semibold text-red-600">{problem}</p>}
        <button type="submit" disabled={busy} className={SUBMIT}>
          {(step === 'email' || step === 'ask') && <Send className="h-4 w-4" />}
          <span>{busy ? 'Please wait...' : { email: 'Send OTP', code: 'Verify OTP', ask: 'Send Request to Admin', adminCode: 'Verify Code', password: 'Save New Password' }[step]}</span>
        </button>
      </form>

      {step === 'ask' && <p className="mt-4 text-xs text-slate-500">Are you the Superadmin? Ask another Superadmin, or make a code on the computer where this app runs.</p>}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <button type="button" onClick={() => onBack(login)} className={LINK}><ArrowLeft className="h-4 w-4" />Back to Sign In</button>
        {step === 'code' && <button type="button" disabled={busy || wait > 0} onClick={sendOtp} className={LINK}>{wait ? `Send again in ${wait}s` : 'Send OTP again'}</button>}
        {step === 'ask' && <button type="button" onClick={() => goTo('adminCode')} className={LINK}>I have a code</button>}
        {step === 'password' && <button type="button" onClick={() => goTo('email')} className={LINK}>Start again</button>}
        {(step === 'email' || step === 'code') && <button type="button" onClick={() => goTo('ask')} className={LINK}>Cannot open your email?</button>}
        {(step === 'ask' || step === 'adminCode') && <button type="button" onClick={() => goTo('email')} className={LINK}>Use email OTP</button>}
      </div>
    </div>
  );
}
