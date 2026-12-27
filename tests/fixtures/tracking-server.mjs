import { createInterface } from 'node:readline';
const pending = new Map();
const reader = createInterface({ input: process.stdin, crlfDelay: Infinity });
const send = message => process.stdout.write(JSON.stringify(message) + '\n');
reader.on('line', line => {
  const message = JSON.parse(line);
  if (message.method === 'hold' || message.method === 'tools/list') {
    pending.set(message.id, message);
    send({ jsonrpc: '2.0', method: 'fixture/held', params: { id: message.id } });
  } else if (message.method === 'release') {
    const request = pending.get(message.params.requestId);
    if (request) {
      pending.delete(request.id);
      send({ jsonrpc: '2.0', id: request.id, result: request.params?.result ?? { value: request.params?.value } });
    }
  } else if (message.method === 'notifications/cancelled') {
    // Deliberately do not cancel execution: prove the proxy still forwards late replies.
    send({ jsonrpc: '2.0', method: 'fixture/cancelled', params: message.params });
  } else if (message.method === 'shutdown') {
    process.exit(0);
  } else {
    send({ jsonrpc: '2.0', id: message.id, result: { ok: true } });
  }
});
reader.on('close', () => {
  for (const request of pending.values()) {
    if (request.params?.respondOnEof) {
      send({ jsonrpc: '2.0', id: request.id, result: request.params.result });
    }
  }
});
