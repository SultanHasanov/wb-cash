const BASE_URL = 'https://1ac6f6db5c22024a.mokky.dev/items';

async function request(url, options) {
  const response = await fetch(url, options);

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Ошибка API ${response.status}: ${text || response.statusText}`);
  }

  if (response.status === 204) return null;

  const text = await response.text();
  if (!text.trim()) return null;

  return JSON.parse(text);
}

async function getAll(type) {
  return request(`${BASE_URL}?type=${encodeURIComponent(type)}`);
}

async function create(record) {
  return request(BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(record),
  });
}

async function patch(id, partial) {
  return request(`${BASE_URL}/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(partial),
  });
}

async function remove(id) {
  return request(`${BASE_URL}/${id}`, { method: 'DELETE' });
}

window.API = { BASE_URL, getAll, create, patch, remove };
