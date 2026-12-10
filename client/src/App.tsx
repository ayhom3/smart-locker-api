import { useEffect, useRef, useState } from 'react';
import {
  API_BASE_URL,
  assignParcel,
  fetchEvents,
  fetchLocations,
  releaseCompartment,
  verifyPin,
} from './api';
import type {
  BackendLogEvent,
  Compartment,
  CompartmentEvent,
  Location,
  Role,
} from './types';

type GroupedLogEvent = BackendLogEvent & { highlight: boolean };

export default function App() {
  const [role, setRole] = useState<Role>('COURIER');
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Per-compartment PIN inputs isolated per role terminal
  const [pinInputs, setPinInputs] = useState<Record<Role, Record<string, string>>>({
    GUEST: {},
    CUSTOMER: {},
    COURIER: {},
  });

  // Live SSE backend log stream with per-action burst grouping
  const [logs, setLogs] = useState<GroupedLogEvent[]>([]);
  const [streamConnected, setStreamConnected] = useState<boolean>(false);
  const logContainerRef = useRef<HTMLDivElement | null>(null);
  const burstHighlightRef = useRef<boolean>(false);
  const lastLogTimeRef = useRef<number>(0);

  // Audit history right-hand column state
  const [selectedSlot, setSelectedSlot] = useState<Compartment | null>(null);
  const [events, setEvents] = useState<CompartmentEvent[]>([]);

  async function loadLocations() {
    try {
      const data = await fetchLocations();
      setLocations(data);
    } catch (err) {
      setBanner({
        type: 'err',
        text: `Failed to load locations: ${(err as Error).message}`,
      });
    } finally {
      setLoading(false);
    }
  }

  // 1. Initial data fetch + 2. Open live SSE stream to Express
  useEffect(() => {
    loadLocations();

    const eventSource = new EventSource(`${API_BASE_URL}/stream`);

    eventSource.onopen = () => setStreamConnected(true);
    eventSource.onerror = () => setStreamConnected(false);

    eventSource.onmessage = (event) => {
      try {
        const parsed: BackendLogEvent = JSON.parse(event.data);
        const now = Date.now();
        // Flip background only when a new user action starts (>500ms idle)
        if (now - lastLogTimeRef.current > 500) {
          burstHighlightRef.current = !burstHighlightRef.current;
        }
        lastLogTimeRef.current = now;

        setLogs((prev) => [
          ...prev.slice(-99),
          { ...parsed, highlight: burstHighlightRef.current },
        ]);
      } catch {
        // Ignore heartbeat comments
      }
    };

    return () => {
      eventSource.close();
    };
  }, []);

  // Scroll only inside the log box—never move the main browser page
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  async function handleAssign(comp: Compartment) {
    const trackingId = `DHL-BER-${Math.floor(1000 + Math.random() * 9000)}`;
    const customPin = pinInputs[role][comp.id]?.trim();

    try {
      const res = await assignParcel(comp.id, trackingId, role, customPin);
      setBanner({
        type: 'ok',
        text: `Slot ${comp.slot_number} assigned (${trackingId}) — Generated PIN: ${res.pin_code}`,
      });
      setPinInputs((prev) => ({
        ...prev,
        COURIER: { ...prev.COURIER, [comp.id]: res.pin_code },
      }));
      await loadLocations();
    } catch (err) {
      setBanner({ type: 'err', text: (err as Error).message });
      await loadLocations();
    }
  }

  async function handleVerify(comp: Compartment) {
    const pin = pinInputs[role][comp.id]?.trim() || '';
    try {
      const res = await verifyPin(comp.id, pin, role);
      setBanner({ type: 'ok', text: res.message });
      setPinInputs((prev) => ({
        GUEST: { ...prev.GUEST, [comp.id]: '' },
        CUSTOMER: { ...prev.CUSTOMER, [comp.id]: '' },
        COURIER: { ...prev.COURIER, [comp.id]: '' },
      }));
      await loadLocations();
    } catch (err) {
      setBanner({ type: 'err', text: (err as Error).message });
      await loadLocations();
    }
  }

  async function handleRelease(comp: Compartment) {
    try {
      const res = await releaseCompartment(comp.id, role);
      setBanner({ type: 'ok', text: res.message });
      setPinInputs((prev) => ({
        GUEST: { ...prev.GUEST, [comp.id]: '' },
        CUSTOMER: { ...prev.CUSTOMER, [comp.id]: '' },
        COURIER: { ...prev.COURIER, [comp.id]: '' },
      }));
      await loadLocations();
    } catch (err) {
      setBanner({ type: 'err', text: (err as Error).message });
      await loadLocations();
    }
  }

  async function handleViewEvents(comp: Compartment) {
    try {
      const list = await fetchEvents(comp.id);
      setSelectedSlot(comp);
      setEvents(list);
    } catch (err) {
      setBanner({ type: 'err', text: (err as Error).message });
    }
  }

  return (
    <div className="layout">
      {banner && (
        <div className={`banner ${banner.type}`}>
          <span>{banner.text}</span>
          <button className="close-btn" onClick={() => setBanner(null)}>
            x
          </button>
        </div>
      )}

      <main className="workspace">
        {/* Column 1: Berlin Locker Locations & 2x2 Compartment Grids */}
        <section className="lockers-panel">
          {loading ? (
            <p>Loading Berlin locker locations...</p>
          ) : (
            (locations ?? []).map((loc) => (
              <div key={loc.id} className="location-card">
                <h2>
                  {loc.name}
                  {loc.code && <span className="muted"> ({loc.code})</span>}
                </h2>
                <p className="address">{loc.address}</p>

                {(loc.lockers ?? []).map((locker) => (
                  <div key={locker.id} className="locker-group">
                    <h3>
                      Cabinet {locker.code}
                      {locker.name ? ` — ${locker.name}` : ''}
                    </h3>

                    <div className="slots-grid">
                      {(locker.compartments ?? []).map((comp) => (
                        <div key={comp.id} className={`slot-card state-${comp.state}`}>
                          <div className="slot-header">
                            <strong>Slot {comp.slot_number}</strong>
                            <span className={`badge badge-${comp.state}`}>
                              {comp.state}
                            </span>
                          </div>

                          <div className="slot-meta">
                            <div>
                              Tracking: {comp.tracking_id ? comp.tracking_id : 'None'}
                            </div>
                            <div>Failed PINs: {comp.failed_attempts} / 3</div>
                          </div>

                          <div className="slot-inputs">
                            <input
                              type="text"
                              maxLength={4}
                              placeholder="4-digit PIN"
                              value={pinInputs[role][comp.id] ?? ''}
                              onChange={(e) =>
                                setPinInputs((prev) => ({
                                  ...prev,
                                  [role]: {
                                    ...prev[role],
                                    [comp.id]: e.target.value,
                                  },
                                }))
                              }
                            />
                          </div>

                          <div className="slot-actions">
                            <button className="btn" onClick={() => handleAssign(comp)}>
                              Assign
                            </button>
                            <button className="btn" onClick={() => handleVerify(comp)}>
                              Verify PIN
                            </button>
                            <button className="btn" onClick={() => handleRelease(comp)}>
                              Release
                            </button>
                            <button
                              className="btn secondary"
                              onClick={() => handleViewEvents(comp)}
                            >
                              History
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ))
          )}
        </section>

        {/* Column 2: Live SSE Backend Stream & Role Terminal Switcher */}
        <aside className="telemetry-panel">
          <div className="telemetry-header">
            <div className="telemetry-title-group">
              <h3>Live Backend Stream</h3>
              <span className={streamConnected ? 'status-dot online' : 'status-dot offline'}>
                {streamConnected ? 'SSE Connected' : 'Disconnected'}
              </span>
            </div>

            <div className="telemetry-controls">
              <div className="role-switcher">
                <span className="muted">Role:</span>
                {(['GUEST', 'CUSTOMER', 'COURIER'] as Role[]).map((r) => (
                  <button
                    key={r}
                    className={role === r ? 'btn btn-sm active' : 'btn btn-sm'}
                    onClick={() => {
                      setRole(r);
                      setBanner(null);
                    }}
                  >
                    {r}
                  </button>
                ))}
              </div>

              <button className="btn btn-sm secondary" onClick={() => setLogs([])}>
                Clear
              </button>
            </div>
          </div>

          <div className="log-console" ref={logContainerRef}>
            {logs.length === 0 ? (
              <p className="muted">
                Waiting for backend activity... Click any action button on the left.
              </p>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className={`log-line cat-${log.category}${log.highlight ? ' burst-highlight' : ''}`}
                >
                  <span className="log-time">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </span>
                  <span className="log-cat">[{log.category}]</span>
                  <span className="log-msg">{log.message}</span>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Column 3: PostgreSQL Audit History */}
        <aside className="history-panel">
          <div className="history-header">
            <h3>
              {selectedSlot
                ? `Audit History — Slot ${selectedSlot.slot_number}`
                : 'Audit History'}
            </h3>
            {selectedSlot && (
              <button className="btn btn-sm secondary" onClick={() => setSelectedSlot(null)}>
                Clear
              </button>
            )}
          </div>

          {!selectedSlot ? (
            <p className="muted">
              Click <strong>History</strong> on any locker slot to inspect its PostgreSQL event trail.
            </p>
          ) : (events ?? []).length === 0 ? (
            <p className="muted">No events logged for this compartment yet.</p>
          ) : (
            <ul className="event-list">
              {(events ?? []).map((ev) => (
                <li key={ev.id}>
                  <strong>{ev.event_type}</strong> by <code>{ev.actor_role}</code>{' '}
                  <span className="muted">
                    ({new Date(ev.created_at).toLocaleTimeString()})
                  </span>
                  {ev.details && (
                    <code className="details">{JSON.stringify(ev.details)}</code>
                  )}
                </li>
              ))}
            </ul>
          )}
        </aside>
      </main>
    </div>
  );
}