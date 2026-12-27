// Фоновый service worker: выполняет fetch от имени расширения (с host_permissions),
// поэтому на него не действует CORS страницы music.yandex.ru и CDN strm.yandex.net.

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000; // 32 КБ, чтобы не переполнить стек вызовов
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function proxyFetch(url, { asBase64 = false, withCredentials = false } = {}) {
  const res = await fetch(url, {
    credentials: withCredentials ? 'include' : 'omit',
    redirect: 'follow'
  });

  if (!res.ok) {
    throw new Error(`Запрос ${new URL(url).hostname} вернул ${res.status}`);
  }

  if (asBase64) {
    const buffer = await res.arrayBuffer();
    if (!buffer.byteLength) {
      throw new Error('Сервер вернул пустой файл (0 байт)');
    }
    return {
      ok: true,
      status: res.status,
      size: buffer.byteLength,
      contentType: res.headers.get('content-type') || '',
      base64: arrayBufferToBase64(buffer)
    };
  }

  return {
    ok: true,
    status: res.status,
    text: await res.text()
  };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== 'YM_DL_FETCH' || !msg.url) return false;

  proxyFetch(msg.url, msg.options || {})
    .then(data => sendResponse({ ok: true, data }))
    .catch(err => sendResponse({ ok: false, error: err?.message || String(err) }));

  // Сообщаем Chrome, что ответим асинхронно
  return true;
});
