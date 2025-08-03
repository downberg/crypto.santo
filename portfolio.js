/*
 * Interactive portfolio manager for CryptoHub.
 *
 * This script replaces the static demo portfolio with a user‑driven
 * builder. Users must be logged in (via the login page) to access
 * their portfolio. Each account has its own portfolio stored in
 * localStorage. Users can add arbitrary coin identifiers along with
 * the amount they hold. The app attempts to fetch live USD prices
 * from the public CoinGecko API; when unavailable, prices default
 * to zero. Totals are calculated on the fly and persisted when
 * holdings change.
 */

document.addEventListener('DOMContentLoaded', () => {
  const loginMessageEl = document.getElementById('portfolio-login-message');
  const builderEl = document.getElementById('portfolio-builder');
  const table = document.getElementById('portfolio-table');
  const tbody = document.getElementById('portfolio-body');
  const errorEl = document.getElementById('portfolio-error');

  // Retrieve stored user information. Users are saved as a map of
  // username → { password, portfolio: [ { id, amount } ] } in localStorage.
  function getUsers() {
    try {
      return JSON.parse(localStorage.getItem('cryptohubUsers')) || {};
    } catch (e) {
      console.warn('Konnte Benutzerdaten nicht auslesen:', e);
      return {};
    }
  }

  // Persist the updated users map back to localStorage.
  function setUsers(users) {
    localStorage.setItem('cryptohubUsers', JSON.stringify(users));
  }

  // Identify the currently logged in user. The login script sets
  // cryptohubCurrentUser on successful authentication.
  const currentUser = localStorage.getItem('cryptohubCurrentUser');
  const users = getUsers();

  // If there is no authenticated user, prompt to log in and exit.
  if (!currentUser || !users[currentUser]) {
    loginMessageEl.innerHTML =
      '<p>Bitte melden Sie sich an, um Ihr Portfolio zu verwalten.</p>' +
      '<a href="login.html" class="button">Zur Anmeldung</a>';
    return;
  }

  // Ensure the user object has a portfolio property. This code uses
  // defensive copying of the holdings array so that mutations do not
  // inadvertently leak into the users object before save() is called.
  if (!Array.isArray(users[currentUser].portfolio)) {
    users[currentUser].portfolio = [];
    setUsers(users);
  }
  let holdings = users[currentUser].portfolio.slice();

  /**
   * Persist the current holdings for the logged in user. This writes
   * back the entire users map to localStorage. Always call this after
   * modifying the holdings array to ensure the data is durable across
   * sessions.
   */
  function save() {
    users[currentUser].portfolio = holdings;
    setUsers(users);
  }

  /**
   * Render the portfolio builder UI. The UI consists of a small form
   * for adding new coins, a list of the existing holdings with remove
   * buttons and a save button. Each time the builder is rendered the
   * event handlers are reattached to ensure they operate on the current
   * state.
   */
  function renderBuilder() {
    // Clear previous builder content
    builderEl.innerHTML = '';

    // Form for adding a new holding
    const form = document.createElement('form');
    form.id = 'add-coin-form';
    form.style.display = 'flex';
    form.style.flexWrap = 'wrap';
    form.style.gap = '0.5rem';
    form.style.alignItems = 'center';
    form.innerHTML = `
      <label for="coin-id" style="min-width:120px">Coin&nbsp;ID:</label>
      <input type="text" id="coin-id" placeholder="z.B. bitcoin" required style="flex:1; padding:0.4rem; border-radius:4px; border:1px solid #444;" />
      <label for="coin-amount">Menge:</label>
      <input type="number" id="coin-amount" step="0.00000001" min="0" placeholder="0" required style="width:120px; padding:0.4rem; border-radius:4px; border:1px solid #444;" />
      <button type="submit" class="button">Hinzufügen</button>
    `;
    builderEl.appendChild(form);

    // List of current holdings with remove buttons
    const list = document.createElement('ul');
    list.style.listStyle = 'none';
    list.style.padding = '0';
    list.style.margin = '1rem 0';
    holdings.forEach((item, index) => {
      const li = document.createElement('li');
      li.style.marginBottom = '0.5rem';
      li.style.display = 'flex';
      li.style.alignItems = 'center';
      li.style.gap = '1rem';
      // Show the id and amount; emphasise the id for clarity
      const text = document.createElement('span');
      text.innerHTML = `<strong>${item.id}</strong> – ${item.amount}`;
      const removeBtn = document.createElement('button');
      removeBtn.textContent = 'Entfernen';
      removeBtn.className = 'button';
      removeBtn.style.backgroundColor = '#ff6b6b';
      removeBtn.dataset.index = index.toString();
      li.appendChild(text);
      li.appendChild(removeBtn);
      list.appendChild(li);
    });
    if (holdings.length > 0) {
      builderEl.appendChild(list);
    }

    // Save button allows the user to explicitly persist their changes
    const saveBtn = document.createElement('button');
    saveBtn.textContent = 'Portfolio speichern';
    saveBtn.className = 'button';
    builderEl.appendChild(saveBtn);

    // Handle adding a new holding
    form.onsubmit = (e) => {
      e.preventDefault();
      const coinInput = document.getElementById('coin-id');
      const amountInput = document.getElementById('coin-amount');
      const coinId = coinInput.value.trim().toLowerCase();
      const amount = parseFloat(amountInput.value);
      if (!coinId || isNaN(amount) || amount <= 0) {
        alert('Bitte geben Sie eine gültige Coin‑ID und Menge ein.');
        return;
      }
      // Push the new holding and persist
      holdings.push({ id: coinId, amount: amount });
      save();
      // Rebuild the builder and portfolio table to reflect the change
      renderBuilder();
      renderPortfolio(holdings);
      // Reset the form fields
      coinInput.value = '';
      amountInput.value = '';
    };

    // Attach remove event listeners
    list.querySelectorAll('button[data-index]').forEach((btn) => {
      btn.onclick = () => {
        const idx = parseInt(btn.dataset.index, 10);
        if (!isNaN(idx)) {
          holdings.splice(idx, 1);
          save();
          renderBuilder();
          renderPortfolio(holdings);
        }
      };
    });

    // Attach save event
    saveBtn.onclick = () => {
      save();
      // Provide feedback via a transient status message
      errorEl.textContent = 'Portfolio gespeichert.';
      setTimeout(() => (errorEl.textContent = ''), 3000);
      renderPortfolio(holdings);
    };
  }

  /**
   * Fetch live USD prices from CoinGecko and render the holdings table.
   * When the API call fails, the prices fall back to zero. The table
   * remains hidden when there are no holdings to display.
   *
   * @param {Array<{id: string, amount: number}>} hlist
   */
  async function renderPortfolio(hlist) {
    // Clear previous content and errors
    errorEl.textContent = '';
    tbody.innerHTML = '';
    if (!hlist || hlist.length === 0) {
      table.style.display = 'none';
      return;
    }

    table.style.display = '';
    let prices = {};
    // Build the comma‑separated list of IDs for the API call
    const ids = hlist.map((h) => h.id).join(',');
    const apiUrl = `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd`;
    try {
      const res = await fetch(apiUrl, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP Fehler: ${res.status}`);
      prices = await res.json();
    } catch (err) {
      console.warn('Fehler beim Abrufen der Preise:', err);
      errorEl.textContent =
        'Live‑Preise konnten nicht geladen werden. Die Werte werden mit Nullpreisen angezeigt.';
    }
    let total = 0;
    hlist.forEach((item) => {
      const price = prices[item.id]?.usd || 0;
      const value = price * item.amount;
      total += value;
      const row = document.createElement('tr');
      row.innerHTML = `
        <td>${item.id}</td>
        <td>${item.amount}</td>
        <td>$${price.toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}</td>
        <td>$${value.toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}</td>
      `;
      tbody.appendChild(row);
    });
    const totalRow = document.createElement('tr');
    totalRow.innerHTML = `
      <td colspan="3" style="font-weight:bold">Gesamtwert</td>
      <td style="font-weight:bold">$${total.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}</td>
    `;
    tbody.appendChild(totalRow);
  }

  // Initial render
  renderBuilder();
  renderPortfolio(holdings);
});