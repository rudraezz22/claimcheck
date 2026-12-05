import { demoRequest, isStaticDemo } from './demo.js';

// Thin fetch wrapper. Every failure becomes an ApiError with the server's
// human message and, when validation failed, the per-field messages.
export class ApiError extends Error {
  constructor(message, status, fields) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields || {};
  }
}

async function request(method, path, body) {
  // GitHub Pages is static: fall back to the browser-only demo store.
  if (isStaticDemo()) {
    try {
      return await demoRequest(method, path, body);
    } catch (error) {
      throw new ApiError(error.message || 'Something went wrong. Try again.', error.status || 400, error.fields);
    }
  }

  let response;
  try {
    response = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new ApiError("Couldn't reach the board. Check your connection and try again.", 0);
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw new ApiError(
      (data && data.error) || 'Something went wrong. Try again.',
      response.status,
      data && data.fields
    );
  }
  return data;
}

export const api = {
  listItems(params = {}) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value) query.set(key, value);
    }
    const suffix = query.toString();
    return request('GET', `/api/items${suffix ? `?${suffix}` : ''}`);
  },
  getStats() {
    return request('GET', '/api/stats');
  },
  getItem(id) {
    return request('GET', `/api/items/${encodeURIComponent(id)}`);
  },
  createItem(payload) {
    return request('POST', '/api/items', payload);
  },
  createClaim(itemId, payload) {
    return request('POST', `/api/items/${encodeURIComponent(itemId)}/claims`, payload);
  },
  getManage(token) {
    return request('GET', `/api/manage/${encodeURIComponent(token)}`);
  },
  replyAsPoster(token, claimId, message) {
    return request('POST', `/api/manage/${encodeURIComponent(token)}/claims/${encodeURIComponent(claimId)}/messages`, {
      message
    });
  },
  markReturned(token) {
    return request('PATCH', `/api/manage/${encodeURIComponent(token)}/return`);
  },
  deletePost(token) {
    return request('DELETE', `/api/manage/${encodeURIComponent(token)}`);
  },
  getThread(token) {
    return request('GET', `/api/thread/${encodeURIComponent(token)}`);
  },
  replyAsClaimant(token, message) {
    return request('POST', `/api/thread/${encodeURIComponent(token)}/messages`, { message });
  }
};
