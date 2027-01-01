import React, { useEffect, useMemo, useState } from 'react';
import Icon from '../Components/Icon';
import ClientPdfDialog from '../Components/ClientPdfDialog';
import { saveAppData } from './localData';

const STORAGE_KEY = 'calisthenics-payment-records';
const CLIENT_STORAGE_KEY = 'calisthenics-client-records';

const getCurrentMonth = () => getToday().slice(0, 7);

const getToday = () => {
  const today = new Date();
  const localOffset = today.getTimezoneOffset() * 60_000;
  return new Date(today.getTime() - localOffset).toISOString().slice(0, 10);
};

const getPaymentClientName = (payment, clients) =>
  clients.find((client) => client.id === payment.clientId)?.name || payment.clientName;

const getInitialPayments = () => {
  try {
    const savedPayments = localStorage.getItem(STORAGE_KEY);
    const payments = savedPayments ? JSON.parse(savedPayments) : [];
    const validPayments =
      Array.isArray(payments) &&
      payments.every(
        (payment) =>
          payment &&
          typeof payment.id === 'string' &&
          typeof payment.clientName === 'string' &&
          typeof payment.amount === 'string' &&
          Number.isFinite(Number(payment.amount)) &&
          Number(payment.amount) > 0 &&
          typeof payment.datePaid === 'string' &&
          (typeof payment.clientId === 'string' || payment.clientId === undefined) &&
          (typeof payment.paymentMethod === 'string' || payment.paymentMethod === undefined)
      );

    if (!validPayments) throw new Error('Stored payments have an invalid format.');

    return { payments, error: '' };
  } catch (error) {
    console.error('Unable to load saved payments.', error);
    return {
      payments: [],
      error: 'Saved payments could not be loaded. New payments will not overwrite them.',
    };
  }
};

const getInitialClients = () => {
  try {
    const savedClients = localStorage.getItem(CLIENT_STORAGE_KEY);
    const clients = savedClients ? JSON.parse(savedClients) : [];
    const validClients =
      Array.isArray(clients) &&
      clients.every(
        (client) =>
          client &&
          typeof client.id === 'string' &&
          typeof client.name === 'string' &&
          (typeof client.monthlyFee === 'string' || client.monthlyFee === undefined) &&
          (['Active', 'Inactive'].includes(client.status) || client.status === undefined)
      );
    if (!validClients) throw new Error('Stored clients have an invalid format.');

    return {
      clients: clients
        .map((client) => ({
          ...client,
          monthlyFee: client.monthlyFee || '',
          status: client.status || 'Active',
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      error: '',
    };
  } catch (error) {
    console.error('Unable to load client name suggestions.', error);
    return {
      clients: [],
      error: 'Saved clients could not be loaded. Check the Clients page before recording or reviewing payments.',
    };
  }
};

const Payments = () => {
  const [initialPayments] = useState(getInitialPayments);
  const [payments, setPayments] = useState(initialPayments.payments);
  const [storageError, setStorageError] = useState(initialPayments.error);
  const [activeSection, setActiveSection] = useState('add');
  const [editingId, setEditingId] = useState(null);
  const [clientSelection, setClientSelection] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [datePaid, setDatePaid] = useState(getToday);
  const [billingMonth, setBillingMonth] = useState(getCurrentMonth);
  const [searchName, setSearchName] = useState('');
  const [sortOrder, setSortOrder] = useState('date-desc');
  const [initialClientData] = useState(getInitialClients);
  const clients = initialClientData.clients;
  const [pdfRequest, setPdfRequest] = useState(null);

  useEffect(() => {
    if (initialPayments.error) return;

    try {
      Promise.resolve(saveAppData(STORAGE_KEY, payments)).catch((error) => {
        console.error('Unable to save payments to the database.', error);
        setStorageError('Payments could not be saved to the database. Please try again.');
      });
      setStorageError('');
    } catch (error) {
      console.error('Unable to save payments.', error);
      setStorageError('Payments could not be saved in this browser.');
    }
  }, [initialPayments.error, payments]);

  const filteredPayments = useMemo(() => {
    const normalizedSearch = searchName.trim().toLocaleLowerCase();
    const filtered = payments.filter((payment) =>
      getPaymentClientName(payment, clients).toLocaleLowerCase().includes(normalizedSearch)
    );

    return filtered.sort((a, b) => {
      if (sortOrder === 'name-asc') {
        return getPaymentClientName(a, clients).localeCompare(getPaymentClientName(b, clients));
      }
      if (sortOrder === 'name-desc') {
        return getPaymentClientName(b, clients).localeCompare(getPaymentClientName(a, clients));
      }
      if (sortOrder === 'date-asc') return a.datePaid.localeCompare(b.datePaid);
      return b.datePaid.localeCompare(a.datePaid);
    });
  }, [clients, payments, searchName, sortOrder]);

  const monthlyBilling = useMemo(() => {
    const activeClients = clients.filter((client) => client.status === 'Active');
    const billableClients = activeClients.map((client) => {
      const monthlyFee = Number(client.monthlyFee) || 0;
      const paid = payments
        .filter((payment) => {
          if (payment.datePaid.slice(0, 7) !== billingMonth) return false;
          if (payment.clientId) return payment.clientId === client.id;
          return payment.clientName.toLocaleLowerCase() === client.name.toLocaleLowerCase();
        })
        .reduce((total, payment) => total + Number(payment.amount), 0);
      const balance = Math.max(monthlyFee - paid, 0);
      let paymentStatus = 'No monthly fee';

      if (monthlyFee > 0) {
        if (paid === 0) paymentStatus = 'Pending';
        else if (paid >= monthlyFee) paymentStatus = 'Cleared';
        else paymentStatus = 'Paid';
      }

      return { ...client, monthlyFee, paid, balance, paymentStatus };
    });
    const clientsWithFees = billableClients.filter((client) => client.monthlyFee > 0);

    return {
      clients: billableClients,
      expected: clientsWithFees.reduce((total, client) => total + client.monthlyFee, 0),
      paid: clientsWithFees.reduce((total, client) => total + client.paid, 0),
      balance: clientsWithFees.reduce((total, client) => total + client.balance, 0),
      pendingCount: clientsWithFees.filter((client) => client.paymentStatus === 'Pending').length,
      partialCount: clientsWithFees.filter((client) => client.paymentStatus === 'Paid').length,
      clearedCount: clientsWithFees.filter((client) => client.paymentStatus === 'Cleared').length,
    };
  }, [billingMonth, clients, payments]);

  const resetForm = () => {
    setEditingId(null);
    setClientSelection('');
    setAmount('');
    setPaymentMethod('');
    setDatePaid(getToday());
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const selectedClient = clients.find((client) => client.id === clientSelection);
    const legacyClientName = clientSelection.startsWith('legacy:')
      ? clientSelection.slice('legacy:'.length)
      : '';
    const trimmedName = selectedClient?.name || legacyClientName;
    const numericAmount = Number(amount);
    if (!trimmedName || !datePaid || !Number.isFinite(numericAmount) || numericAmount <= 0) return;

    const payment = {
      id: editingId || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      ...(selectedClient ? { clientId: selectedClient.id } : {}),
      clientName: trimmedName,
      amount: String(numericAmount),
      ...(paymentMethod.trim() ? { paymentMethod: paymentMethod.trim() } : {}),
      datePaid,
    };

    setPayments((currentPayments) =>
      editingId
        ? currentPayments.map((item) => (item.id === editingId ? payment : item))
        : [...currentPayments, payment]
    );
    resetForm();
    setActiveSection('list');
  };

  const handleEdit = (payment) => {
    setEditingId(payment.id);
    const savedClientExists = clients.some((client) => client.id === payment.clientId);
    setClientSelection(savedClientExists ? payment.clientId : `legacy:${payment.clientName}`);
    setAmount(payment.amount);
    setPaymentMethod(payment.paymentMethod || '');
    setDatePaid(payment.datePaid);
    setActiveSection('add');
  };

  const handleReceiptDownload = (payment) => {
    const client = clients.find((item) => item.id === payment.clientId) ||
      clients.find((item) => item.name.toLocaleLowerCase() === payment.clientName.toLocaleLowerCase());
    const monthlyFee = Number(client?.monthlyFee);
    const month = payment.datePaid.slice(0, 7);
    const clientPayments = payments.filter((item) =>
      item.datePaid.slice(0, 7) === month &&
      item.datePaid <= payment.datePaid &&
      (payment.clientId
        ? item.clientId === payment.clientId ||
          (!item.clientId && item.clientName.toLocaleLowerCase() === payment.clientName.toLocaleLowerCase())
        : item.clientName.toLocaleLowerCase() === payment.clientName.toLocaleLowerCase())
    );
    const remainingBalance = Number.isFinite(monthlyFee) && monthlyFee > 0
      ? Math.max(monthlyFee - clientPayments.reduce((total, item) => total + Number(item.amount), 0), 0)
      : null;
    setPdfRequest({
      payment,
      clientName: getPaymentClientName(payment, clients),
      remainingBalance,
    });
  };

  const handleDelete = (paymentId) => {
    setPayments((currentPayments) => currentPayments.filter((payment) => payment.id !== paymentId));
    if (editingId === paymentId) resetForm();
  };

  const totalPaid = payments.reduce((total, payment) => total + Number(payment.amount), 0);

  return (
    <main className="attendance-page">
      <header className="attendance-heading">
        <div>
          <p className="attendance-eyebrow">CLIENT MANAGEMENT</p>
          <h1>Payments</h1>
          <p>Record and manage payments made by your clients.</p>
        </div>
        <div className="attendance-summary" aria-label="Payment summary">
          <div>
            <strong>{payments.length}</strong>
            <span>{payments.length === 1 ? 'Payment' : 'Payments'}</span>
          </div>
          <div>
            <strong>{totalPaid.toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong>
            <span>Total paid</span>
          </div>
        </div>
      </header>

      {storageError && <p className="attendance-alert" role="alert">{storageError}</p>}
      {initialClientData.error && (
        <p className="attendance-alert" role="alert">{initialClientData.error}</p>
      )}

      <div className="attendance-tabs" role="tablist" aria-label="Payment sections">
        <button
          type="button"
          role="tab"
          id="add-payment"
          aria-controls="add-payment-panel"
          aria-selected={activeSection === 'add'}
          className={activeSection === 'add' ? 'attendance-tab active' : 'attendance-tab'}
          onClick={() => setActiveSection('add')}
        >
          {editingId ? 'Update payment' : 'Add payment'}
        </button>
        <button
          type="button"
          role="tab"
          id="all-payments"
          aria-controls="all-payments-panel"
          aria-selected={activeSection === 'list'}
          className={activeSection === 'list' ? 'attendance-tab active' : 'attendance-tab'}
          onClick={() => setActiveSection('list')}
        >
          All payments
          <span className="attendance-tab-count">{payments.length}</span>
        </button>
      </div>

      {activeSection === 'add' ? (
        <section
          id="add-payment-panel"
          className="attendance-card"
          role="tabpanel"
          aria-labelledby="add-payment"
        >
          <div className="attendance-section-heading">
            <div>
              <h2>{editingId ? 'Update payment details' : 'Record a payment'}</h2>
              <p>Select a saved client, then enter the amount and payment date.</p>
            </div>
            {editingId && (
              <button type="button" className="attendance-text-button" onClick={resetForm}>
                Cancel edit
              </button>
            )}
          </div>

          <form className="attendance-form" onSubmit={handleSubmit}>
            <label>
              Client name
              <select
                value={clientSelection}
                onChange={(event) => setClientSelection(event.target.value)}
                disabled={!clients.length && !editingId}
                required
              >
                <option value="" disabled>
                  {clients.length ? 'Select a client' : 'Add a client first'}
                </option>
                {editingId && clientSelection.startsWith('legacy:') && (
                  <option value={clientSelection}>
                    {clientSelection.slice('legacy:'.length)} (legacy payment)
                  </option>
                )}
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}{client.status === 'Inactive' ? ' (inactive)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Amount paid
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="Enter amount"
                required
              />
            </label>
            <label>
              Payment method <span>(optional)</span>
              <input
                type="text"
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value)}
                placeholder="e.g. M-Pesa, bank transfer, cash"
              />
            </label>
            <label>
              Date paid
              <input
                type="date"
                value={datePaid}
                onChange={(event) => setDatePaid(event.target.value)}
                required
              />
            </label>
            <div className="attendance-form-actions">
              <button
                type="submit"
                className="attendance-primary-button"
                disabled={!clients.length && !editingId}
              >
                {editingId ? 'Update payment' : 'Save payment'}
              </button>
              {editingId && (
                <button type="button" className="attendance-secondary-button" onClick={resetForm}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>
      ) : (
        <section
          id="all-payments-panel"
          className="attendance-card"
          role="tabpanel"
          aria-labelledby="all-payments"
        >
          <div className="attendance-section-heading">
            <div>
              <h2>All payments</h2>
              <p>Search transactions by client and sort by name or payment date.</p>
            </div>
            <button
              type="button"
              className="attendance-primary-button"
              onClick={() => {
                resetForm();
                setActiveSection('add');
              }}
            >
              + Add payment
            </button>
          </div>

          <div className="attendance-filters">
            <label>
              Search client
              <input
                type="search"
                value={searchName}
                onChange={(event) => setSearchName(event.target.value)}
                placeholder="Find a client"
              />
            </label>
            <label>
              Sort by
              <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}>
                <option value="date-desc">Newest date</option>
                <option value="date-asc">Oldest date</option>
                <option value="name-asc">Name A–Z</option>
                <option value="name-desc">Name Z–A</option>
              </select>
            </label>
          </div>

          <section className="monthly-billing" aria-labelledby="monthly-billing-heading">
            <div className="attendance-section-heading">
              <div>
                <h2 id="monthly-billing-heading">Monthly payment status</h2>
                <p>Active clients only. Partial payments show as Paid with the remaining balance.</p>
              </div>
              <label className="monthly-billing-month">
                Billing month
                <input
                  type="month"
                  value={billingMonth}
                  onChange={(event) => setBillingMonth(event.target.value)}
                />
              </label>
            </div>

            <div className="attendance-summary monthly-billing-summary" aria-label="Monthly billing totals">
              <div>
                <strong>{monthlyBilling.expected.toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong>
                <span>Expected</span>
              </div>
              <div>
                <strong>{monthlyBilling.paid.toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong>
                <span>Received</span>
              </div>
              <div>
                <strong>{monthlyBilling.balance.toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong>
                <span>Outstanding</span>
              </div>
              <div>
                <strong>{monthlyBilling.pendingCount}</strong>
                <span>Pending</span>
              </div>
              <div>
                <strong>{monthlyBilling.partialCount}</strong>
                <span>Part paid</span>
              </div>
              <div>
                <strong>{monthlyBilling.clearedCount}</strong>
                <span>Cleared</span>
              </div>
            </div>

            {monthlyBilling.clients.length ? (
              <div className="attendance-table-wrap monthly-billing-table-wrap">
                <table className="attendance-table">
                  <thead>
                    <tr>
                      <th scope="col">Active client</th>
                      <th scope="col">Agreed monthly</th>
                      <th scope="col">Paid this month</th>
                      <th scope="col">Balance</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthlyBilling.clients.map((client) => (
                      <tr key={client.id}>
                        <td data-label="Active client">{client.name}</td>
                        <td data-label="Agreed monthly">
                          {client.monthlyFee
                            ? client.monthlyFee.toLocaleString(undefined, { maximumFractionDigits: 2 })
                            : 'Not set'}
                        </td>
                        <td data-label="Paid this month">
                          {client.paid.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                        </td>
                        <td data-label="Balance">
                          {client.monthlyFee
                            ? client.balance.toLocaleString(undefined, { maximumFractionDigits: 2 })
                            : '—'}
                        </td>
                        <td data-label="Status">
                          <span className={`payment-status-badge payment-status-${client.paymentStatus
                            .toLocaleLowerCase().replaceAll(' ', '-')}`}>
                            {client.paymentStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="progress-all-on-track" role="status">
                No active clients to include in monthly billing.
              </div>
            )}
          </section>

          {filteredPayments.length ? (
            <div className="attendance-table-wrap">
              <table className="attendance-table">
                <thead>
                  <tr>
                    <th scope="col">Client</th>
                    <th scope="col">Amount paid</th>
                    <th scope="col">Date paid</th>
                    <th scope="col"><span className="attendance-visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPayments.map((payment) => (
                    <tr key={payment.id}>
                      <td data-label="Client">{getPaymentClientName(payment, clients)}</td>
                      <td data-label="Amount paid">
                        {Number(payment.amount).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </td>
                      <td data-label="Date paid">
                        {new Date(`${payment.datePaid}T00:00:00`).toLocaleDateString()}
                      </td>
                      <td className="attendance-actions" data-label="Actions">
                        <button type="button" onClick={() => handleReceiptDownload(payment)}>
                          Download receipt PDF
                        </button>
                        <button type="button" onClick={() => handleEdit(payment)}>Edit</button>
                        <button type="button" onClick={() => handleDelete(payment.id)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="attendance-empty-state">
              <span className="attendance-empty-icon"><Icon name="creditCard" size={30} /></span>
              <h3>{payments.length ? 'No matching payments' : 'No payments recorded yet'}</h3>
              <p>
                {payments.length
                  ? 'Try another client name or clear the search field.'
                  : 'Record your first client payment to see it here.'}
              </p>
              {payments.length === 0 && (
                <button
                  type="button"
                  className="attendance-primary-button"
                  onClick={() => setActiveSection('add')}
                >
                  Record first payment
                </button>
              )}
            </div>
          )}
        </section>
      )}
      {pdfRequest && (
        <ClientPdfDialog
          clientName={pdfRequest.clientName}
          documentName="payment receipt"
          initialComment="Thank you for training with Aspect Calisthenics."
          onCancel={() => setPdfRequest(null)}
          onDownload={async (comment) => {
            const { downloadPaymentReceiptPdf } = await import('./pdfDocuments');
            return downloadPaymentReceiptPdf({ ...pdfRequest, comment });
          }}
        />
      )}
    </main>
  );
};

export default Payments;
