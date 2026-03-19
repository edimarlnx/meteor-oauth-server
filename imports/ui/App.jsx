import React, { useState } from 'react';
import { Meteor } from 'meteor/meteor';
import { useTracker } from 'meteor/react-meteor-data';
import { Accounts } from 'meteor/accounts-base';

const styles = {
  body: {
    minHeight: '100vh',
    margin: 0,
    background: '#f1f5f9',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    background: '#fff',
    borderRadius: 8,
    padding: '2rem',
    width: '100%',
    maxWidth: 400,
    boxShadow: '0 4px 12px rgba(0,0,0,.1)',
  },
  h1: { fontSize: '1.25rem', color: '#1e293b', marginBottom: '.5rem' },
  subtitle: { fontSize: '.875rem', color: '#64748b', marginBottom: '1.5rem' },
  label: { display: 'block', fontSize: '.875rem', color: '#374151', marginBottom: '.25rem' },
  input: {
    width: '100%', border: '1px solid #d1d5db', borderRadius: 6,
    padding: '.5rem .75rem', fontSize: '1rem', marginBottom: '1rem',
    outline: 'none', boxSizing: 'border-box',
  },
  btnPrimary: {
    width: '100%', background: '#2563eb', color: '#fff', border: 'none',
    borderRadius: 6, padding: '.65rem', fontSize: '1rem', cursor: 'pointer',
    fontWeight: 500,
  },
  btnDanger: {
    width: '100%', background: '#ef4444', color: '#fff', border: 'none',
    borderRadius: 6, padding: '.65rem', fontSize: '1rem', cursor: 'pointer',
    fontWeight: 500, marginTop: '.75rem',
  },
  alertError: {
    borderRadius: 6, padding: '.5rem .75rem', fontSize: '.875rem',
    marginBottom: '1rem', background: '#fef2f2', color: '#dc2626',
    border: '1px solid #fecaca',
  },
  userInfo: { marginBottom: '1.5rem' },
  row: { display: 'flex', justifyContent: 'space-between', padding: '.4rem 0', borderBottom: '1px solid #f1f5f9' },
  rowLabel: { fontSize: '.875rem', color: '#94a3b8' },
  rowValue: { fontSize: '.875rem', color: '#1e293b', fontWeight: 500 },
  badge: {
    display: 'inline-block', background: '#dcfce7', color: '#16a34a',
    borderRadius: 4, padding: '.1rem .5rem', fontSize: '.75rem', fontWeight: 600,
  },
};

function LoginForm() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    Meteor.loginWithPassword(username, password, (err) => {
      setLoading(false);
      if (err) setError('Invalid credentials.');
    });
  };

  const fillTest = () => {
    setUsername('testuser');
    setPassword('testpassword');
  };

  return (
    <form onSubmit={handleSubmit}>
      <h1 style={styles.h1}>Sign in</h1>
      <p style={styles.subtitle}>Meteor OAuth Server</p>
      {error && <div style={styles.alertError}>{error}</div>}
      <label style={styles.label}>Username or email</label>
      <input
        style={styles.input}
        type="text"
        value={username}
        onChange={e => setUsername(e.target.value)}
        autoFocus
        autoComplete="username"
      />
      <label style={styles.label}>Password</label>
      <input
        style={styles.input}
        type="password"
        value={password}
        onChange={e => setPassword(e.target.value)}
        autoComplete="current-password"
      />
      <button style={styles.btnPrimary} type="submit" disabled={loading}>
        {loading ? 'Signing in…' : 'Sign in'}
      </button>
      <button
        style={{ ...styles.btnPrimary, background: '#64748b', marginTop: '.5rem' }}
        type="button"
        onClick={fillTest}
      >
        Fill test credentials
      </button>
    </form>
  );
}

function UserProfile({ user }) {
  const handleLogout = () => Meteor.logout();

  return (
    <div>
      <h1 style={styles.h1}>Logged in</h1>
      <p style={styles.subtitle}>Authenticated user data</p>
      <div style={styles.userInfo}>
        <div style={styles.row}>
          <span style={styles.rowLabel}>ID</span>
          <span style={{ ...styles.rowValue, fontSize: '.75rem', fontFamily: 'monospace' }}>{user._id}</span>
        </div>
        <div style={styles.row}>
          <span style={styles.rowLabel}>Username</span>
          <span style={styles.rowValue}>{user.username || '—'}</span>
        </div>
        <div style={styles.row}>
          <span style={styles.rowLabel}>Email</span>
          <span style={styles.rowValue}>{user.emails?.[0]?.address || '—'}</span>
        </div>
        <div style={styles.row}>
          <span style={styles.rowLabel}>First name</span>
          <span style={styles.rowValue}>{user.profile?.firstName || '—'}</span>
        </div>
        <div style={styles.row}>
          <span style={styles.rowLabel}>Last name</span>
          <span style={styles.rowValue}>{user.profile?.lastName || '—'}</span>
        </div>
        <div style={styles.row}>
          <span style={styles.rowLabel}>Status</span>
          <span style={styles.badge}>active</span>
        </div>
        {(user.profile?.grafanaOrgs || []).length > 0 && (
          <div style={{ ...styles.row, flexDirection: 'column', gap: '.25rem', borderBottom: 'none' }}>
            <span style={styles.rowLabel}>Grafana orgs</span>
            {user.profile.grafanaOrgs.map((o, i) => (
              <span key={i} style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={styles.rowValue}>{o.org}</span>
                <span style={{ ...styles.badge, background: o.role === 'Admin' ? '#dbeafe' : '#f1f5f9', color: o.role === 'Admin' ? '#1d4ed8' : '#475569' }}>{o.role}</span>
              </span>
            ))}
          </div>
        )}
      </div>
      <button style={styles.btnDanger} onClick={handleLogout}>Sign out</button>
    </div>
  );
}

export const App = () => {
  const { user, isLoading } = useTracker(() => ({
    user: Meteor.user(),
    isLoading: Meteor.loggingIn(),
  }));

  return (
    <div style={styles.body}>
      <div style={styles.card}>
        {isLoading
          ? <p style={styles.subtitle}>Loading…</p>
          : user
            ? <UserProfile user={user} />
            : <LoginForm />
        }
      </div>
    </div>
  );
};
