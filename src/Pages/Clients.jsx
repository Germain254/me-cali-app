import React, { useEffect, useMemo, useState } from 'react';
import Icon from '../Components/Icon';
import { saveAppData } from './localData';

const STORAGE_KEY = 'calisthenics-client-records';

const getToday = () => {
  const today = new Date();
  const localOffset = today.getTimezoneOffset() * 60_000;
  return new Date(today.getTime() - localOffset).toISOString().slice(0, 10);
};

const getInitialClients = () => {
  try {
    const savedClients = localStorage.getItem(STORAGE_KEY);
    const clients = savedClients ? JSON.parse(savedClients) : [];
    const validClients =
      Array.isArray(clients) &&
      clients.every(
        (client) =>
          client &&
          typeof client.id === 'string' &&
          typeof client.name === 'string' &&
          typeof client.dateJoined === 'string' &&
          (typeof client.age === 'string' || client.age === undefined) &&
          (typeof client.phone === 'string' || client.phone === undefined) &&
          (typeof client.gender === 'string' || client.gender === undefined) &&
          (typeof client.medicalConditions === 'string' || client.medicalConditions === undefined) &&
          (typeof client.monthlyFee === 'string' || client.monthlyFee === undefined) &&
          (['Active', 'Inactive'].includes(client.status) || client.status === undefined)
      );

    if (!validClients) throw new Error('Stored clients have an invalid format.');

    return {
      clients: clients.map((client) => ({
        ...client,
        monthlyFee: client.monthlyFee || '',
        status: client.status || 'Active',
      })),
      error: '',
    };
  } catch (error) {
    console.error('Unable to load saved clients.', error);
    return {
      clients: [],
      error: 'Saved clients could not be loaded. New clients will not overwrite them.',
    };
  }
};

const Clients = () => {
  const [initialClients] = useState(getInitialClients);
  const [clients, setClients] = useState(initialClients.clients);
  const [storageError, setStorageError] = useState(initialClients.error);
  const [activeSection, setActiveSection] = useState('add');
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState('');
  const [medicalConditions, setMedicalConditions] = useState('');
  const [dateJoined, setDateJoined] = useState(getToday);
  const [monthlyFee, setMonthlyFee] = useState('');
  const [status, setStatus] = useState('Active');
  const [searchName, setSearchName] = useState('');
  const [sortOrder, setSortOrder] = useState('name-asc');

  useEffect(() => {
    if (initialClients.error) return;

    try {
      Promise.resolve(saveAppData(STORAGE_KEY, clients)).catch((error) => {
        console.error('Unable to save clients to the database.', error);
        setStorageError('Clients could not be saved to the database. Please try again.');
      });
      setStorageError('');
    } catch (error) {
      console.error('Unable to save clients.', error);
      setStorageError('Clients could not be saved in this browser.');
    }
  }, [clients, initialClients.error]);

  const filteredClients = useMemo(() => {
    const normalizedSearch = searchName.trim().toLocaleLowerCase();
    const filtered = clients.filter((client) =>
      `${client.name} ${client.phone || ''}`.toLocaleLowerCase().includes(normalizedSearch)
    );

    return filtered.sort((a, b) =>
      sortOrder === 'name-desc'
        ? b.name.localeCompare(a.name)
        : a.name.localeCompare(b.name)
    );
  }, [clients, searchName, sortOrder]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setAge('');
    setPhone('');
    setGender('');
    setMedicalConditions('');
    setDateJoined(getToday());
    setMonthlyFee('');
    setStatus('Active');
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName || !dateJoined) return;

    const existingClient = clients.find((item) => item.id === editingId);
    const client = {
      ...existingClient,
      id: editingId || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name: trimmedName,
      age: age.trim(),
      phone: phone.trim(),
      gender: gender.trim(),
      medicalConditions: medicalConditions.trim(),
      dateJoined,
      monthlyFee: monthlyFee.trim(),
      status,
    };

    setClients((currentClients) =>
      editingId
        ? currentClients.map((item) => (item.id === editingId ? client : item))
        : [...currentClients, client]
    );
    resetForm();
    setActiveSection('list');
  };

  const handleEdit = (client) => {
    setEditingId(client.id);
    setName(client.name);
    setAge(client.age || '');
    setPhone(client.phone || '');
    setGender(client.gender || '');
    setMedicalConditions(client.medicalConditions || '');
    setDateJoined(client.dateJoined);
    setMonthlyFee(client.monthlyFee || '');
    setStatus(client.status || 'Active');
    setActiveSection('add');
  };

  const handleDelete = (clientId) => {
    setClients((currentClients) => currentClients.filter((client) => client.id !== clientId));
    if (editingId === clientId) resetForm();
  };

  return (
    <main className="attendance-page">
      <header className="attendance-heading">
        <div>
          <p className="attendance-eyebrow">CLIENT MANAGEMENT</p>
          <h1>Clients</h1>
          <p>Keep client details organized and easy to find.</p>
        </div>
        <div className="attendance-summary" aria-label="Client summary">
          <div>
            <strong>{clients.length}</strong>
            <span>{clients.length === 1 ? 'Client' : 'Clients'}</span>
          </div>
        </div>
      </header>

      {storageError && <p className="attendance-alert" role="alert">{storageError}</p>}

      <div className="attendance-tabs" role="tablist" aria-label="Client sections">
        <button
          type="button"
          role="tab"
          id="add-client"
          aria-controls="add-client-panel"
          aria-selected={activeSection === 'add'}
          className={activeSection === 'add' ? 'attendance-tab active' : 'attendance-tab'}
          onClick={() => setActiveSection('add')}
        >
          {editingId ? 'Update client' : 'Add client'}
        </button>
        <button
          type="button"
          role="tab"
          id="all-clients"
          aria-controls="all-clients-panel"
          aria-selected={activeSection === 'list'}
          className={activeSection === 'list' ? 'attendance-tab active' : 'attendance-tab'}
          onClick={() => setActiveSection('list')}
        >
          All clients
          <span className="attendance-tab-count">{clients.length}</span>
        </button>
      </div>

      {activeSection === 'add' ? (
        <section
          id="add-client-panel"
          className="attendance-card"
          role="tabpanel"
          aria-labelledby="add-client"
        >
          <div className="attendance-section-heading">
            <div>
              <h2>{editingId ? 'Update client details' : 'Add a client'}</h2>
              <p>Save the details you need to keep track of each client.</p>
            </div>
            {editingId && (
              <button type="button" className="attendance-text-button" onClick={resetForm}>
                Cancel edit
              </button>
            )}
          </div>

          <p className="attendance-alert client-medical-privacy-note">
            Medical information is sensitive and is stored only in this browser. Add only details needed for training.
          </p>

          <form className="attendance-form" onSubmit={handleSubmit}>
            <label>
              Name
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Enter client name"
                autoComplete="name"
                required
              />
            </label>
            <label>
              Age <span>(optional)</span>
              <input
                type="number"
                min="1"
                max="120"
                step="1"
                value={age}
                onChange={(event) => setAge(event.target.value)}
                placeholder="Enter age"
              />
            </label>
            <label>
              Phone <span>(optional)</span>
              <input
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="Enter phone number"
                autoComplete="tel"
              />
            </label>
            <label>
              Gender <span>(optional)</span>
              <select
                value={gender}
                onChange={(event) => setGender(event.target.value)}
              >
                <option value="">Select gender</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
            </label>
            <label className="client-medical-field">
              Medical conditions <span>(optional)</span>
              <textarea
                value={medicalConditions}
                onChange={(event) => setMedicalConditions(event.target.value)}
                placeholder="Relevant conditions, injuries, or training considerations"
                rows="3"
              />
            </label>
            <label>
              Date joined
              <input
                type="date"
                value={dateJoined}
                onChange={(event) => setDateJoined(event.target.value)}
                required
              />
            </label>
            <label>
              Agreed monthly amount <span>(optional)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={monthlyFee}
                onChange={(event) => setMonthlyFee(event.target.value)}
                placeholder="Enter monthly amount"
              />
            </label>
            <label>
              Client status
              <select value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </label>
            <div className="attendance-form-actions">
              <button type="submit" className="attendance-primary-button">
                {editingId ? 'Update client' : 'Save client'}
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
          id="all-clients-panel"
          className="attendance-card"
          role="tabpanel"
          aria-labelledby="all-clients"
        >
          <div className="attendance-section-heading">
            <div>
              <h2>All clients</h2>
              <p>Search client names or phone numbers, and sort by name.</p>
            </div>
            <button
              type="button"
              className="attendance-primary-button"
              onClick={() => {
                resetForm();
                setActiveSection('add');
              }}
            >
              + Add client
            </button>
          </div>

          <div className="attendance-filters">
            <label>
              Search clients
              <input
                type="search"
                value={searchName}
                onChange={(event) => setSearchName(event.target.value)}
                placeholder="Find by name or phone"
              />
            </label>
            <label>
              Sort by name
              <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}>
                <option value="name-asc">Name A–Z</option>
                <option value="name-desc">Name Z–A</option>
              </select>
            </label>
          </div>

          {filteredClients.length ? (
            <div className="attendance-table-wrap">
              <table className="attendance-table">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Age</th>
                    <th scope="col">Phone</th>
                    <th scope="col">Gender</th>
                    <th scope="col">Medical conditions</th>
                    <th scope="col">Date joined</th>
                    <th scope="col">Monthly amount</th>
                    <th scope="col">Status</th>
                    <th scope="col"><span className="attendance-visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredClients.map((client) => (
                    <tr key={client.id}>
                      <td data-label="Name">{client.name}</td>
                      <td data-label="Age">{client.age || '—'}</td>
                      <td data-label="Phone">{client.phone || '—'}</td>
                      <td data-label="Gender">{client.gender || '—'}</td>
                      <td data-label="Medical conditions">{client.medicalConditions || '—'}</td>
                      <td data-label="Date joined">
                        {new Date(`${client.dateJoined}T00:00:00`).toLocaleDateString()}
                      </td>
                      <td data-label="Monthly amount">
                        {client.monthlyFee
                          ? Number(client.monthlyFee).toLocaleString(undefined, { maximumFractionDigits: 2 })
                          : 'Not set'}
                      </td>
                      <td data-label="Status">
                        <span className={`progress-badge ${
                          client.status === 'Active' ? 'progress-on-track' : 'progress-no-data'
                        }`}>
                          {client.status || 'Active'}
                        </span>
                      </td>
                      <td className="attendance-actions" data-label="Actions">
                        <button type="button" onClick={() => handleEdit(client)}>Edit</button>
                        <button type="button" onClick={() => handleDelete(client.id)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="attendance-empty-state">
              <span className="attendance-empty-icon"><Icon name="user" size={30} /></span>
              <h3>{clients.length ? 'No matching clients' : 'No clients added yet'}</h3>
              <p>
                {clients.length
                  ? 'Try another search, or clear the search field.'
                  : 'Add your first client to see their details here.'}
              </p>
              {clients.length === 0 && (
                <button
                  type="button"
                  className="attendance-primary-button"
                  onClick={() => setActiveSection('add')}
                >
                  Add first client
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </main>
  );
};

export default Clients;
