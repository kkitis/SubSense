export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const API_DOWN =
  'The API did not respond. Start the backend on port 3001 and try again.';

function messageFor(status, body) {
  if (status === 503) {
    return 'The database is not reachable right now. Neon may be waking up; try again in a few seconds.';
  }
  if (body && typeof body.error === 'string') return body.error;
  // The Vite proxy answers with an empty 5xx when Express is not running.
  if (status >= 500) return API_DOWN;
  return `Request failed with status ${status}.`;
}

async function request(path, options) {
  let response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new ApiError(API_DOWN, 0);
  }

  let body;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok)
    throw new ApiError(messageFor(response.status, body), response.status);
  if (body === null) throw new ApiError(API_DOWN, response.status);
  return body;
}

export function getJson(path) {
  return request(path);
}

// The only write the dashboard makes. It closes a flag; it never touches a subscription or seat.
export async function patchFlag(id, status) {
  const body = await request(`/api/flags/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return body.flag;
}
