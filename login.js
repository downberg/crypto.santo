/*
 * Basic authentication handler for the CryptoHub demo.
 *
 * This script persists user accounts and their portfolios in
 * localStorage. Each account consists of a username, a password and
 * a portfolio array. When the user logs in with an existing account
 * their password is verified before granting access. New users are
 * automatically registered. The name of the currently logged in user
 * is stored separately in cryptohubCurrentUser so that other pages
 * (e.g. the portfolio builder) can reference it.
 *
 * WARNING: This implementation is purely for demonstration and does
 * NOT provide real security. Passwords are stored in plain text in
 * the browser. Never use this approach in production systems.
 */

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('login-form');
  const statusEl = document.getElementById('login-status');
  if (!form) return;

  // Helper to load the users map from localStorage
  function getUsers() {
    try {
      return JSON.parse(localStorage.getItem('cryptohubUsers')) || {};
    } catch (e) {
      console.warn('Konnte Benutzerdaten nicht parsen:', e);
      return {};
    }
  }

  // Helper to persist the users map to localStorage
  function setUsers(users) {
    localStorage.setItem('cryptohubUsers', JSON.stringify(users));
  }

  // Display a greeting if someone is already logged in
  const currentUser = localStorage.getItem('cryptohubCurrentUser');
  const users = getUsers();
  if (currentUser && users[currentUser]) {
    statusEl.textContent = `Willkommen zurück, ${currentUser}!`;
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    if (!username || !password) {
      statusEl.textContent = 'Bitte geben Sie Benutzername und Passwort ein.';
      return;
    }
    // Reload users each submission to avoid stale state if multiple tabs are open
    const allUsers = getUsers();
    const existing = allUsers[username];
    if (existing) {
      // Verify password
      if (existing.password === password) {
        localStorage.setItem('cryptohubCurrentUser', username);
        statusEl.textContent = `Willkommen zurück, ${username}!`;
      } else {
        statusEl.textContent = 'Falsches Passwort. Bitte versuchen Sie es erneut.';
        return;
      }
    } else {
      // Register a new user account
      allUsers[username] = { password: password, portfolio: [] };
      setUsers(allUsers);
      localStorage.setItem('cryptohubCurrentUser', username);
      statusEl.textContent = `Konto für ${username} erstellt und angemeldet.`;
    }
    // Clear the form fields
    form.reset();
  });
});