import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { MemoryStore } from '../src/store/memoryStore.js';

/** Minimal in-process HTTP helper so we need no supertest dependency. */
function listen(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      const { port } = server.address();
      resolve({ server, port });
    });
  });
}

async function req(port, method, path, body) {
  const res = await fetch(`http://localhost:${port}${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* no body */
  }
  return { status: res.status, json };
}

test('acceptance: save slide 4, replay, resume returns 4 exactly once', async () => {
  const { server, port } = await listen(createApp(new MemoryStore()));
  try {
    const base = { userId: 'u1', courseId: 'genai-101', lessonNumber: 2 };
    assert.equal((await req(port, 'POST', '/progress/slide', { ...base, slide: 4 })).status, 200);
    assert.equal((await req(port, 'POST', '/progress/slide', { ...base, slide: 4 })).status, 200); // replay
    const r = await req(port, 'GET', '/resume/u1/genai-101/2');
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { slide: 4, saved: true });
  } finally {
    server.close();
  }
});

test('acceptance: completing a lesson clears resume and updates percent', async () => {
  const { server, port } = await listen(createApp(new MemoryStore()));
  try {
    await req(port, 'POST', '/progress/slide', { userId: 'u1', courseId: 'genai-101', lessonNumber: 1, slide: 3 });
    await req(port, 'POST', '/progress/complete', { userId: 'u1', courseId: 'genai-101', lessonNumber: 1 });
    const resume = await req(port, 'GET', '/resume/u1/genai-101/1');
    assert.deepEqual(resume.json, { slide: 0, saved: false }); // cleared
    const course = await req(port, 'GET', '/course/u1/genai-101');
    assert.equal(course.json.completed, 1);
    assert.equal(course.json.total, 10);
    assert.equal(course.json.percent, 10);
    assert.equal(course.json.certificate, false);
  } finally {
    server.close();
  }
});

test('acceptance: completing all lessons sets certificate=true and replay never unsets it', async () => {
  const { server, port } = await listen(createApp(new MemoryStore()));
  try {
    for (let n = 1; n <= 10; n++) {
      await req(port, 'POST', '/progress/complete', { userId: 'u1', courseId: 'genai-101', lessonNumber: n });
    }
    let course = await req(port, 'GET', '/course/u1/genai-101');
    assert.equal(course.json.certificate, true);
    assert.equal(course.json.percent, 100);

    // Replay an old slide write + an old complete; certificate must stay true.
    await req(port, 'POST', '/progress/slide', { userId: 'u1', courseId: 'genai-101', lessonNumber: 3, slide: 1 });
    await req(port, 'POST', '/progress/complete', { userId: 'u1', courseId: 'genai-101', lessonNumber: 3 });
    course = await req(port, 'GET', '/course/u1/genai-101');
    assert.equal(course.json.certificate, true);
  } finally {
    server.close();
  }
});

test('validation: malformed JSON -> 400, negative slide -> 400, unknown course -> 404', async () => {
  const { server, port } = await listen(createApp(new MemoryStore()));
  try {
    const bad = await fetch(`http://localhost:${port}/progress/slide`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{not json',
    });
    assert.equal(bad.status, 400);

    const neg = await req(port, 'POST', '/progress/slide', { userId: 'u1', courseId: 'genai-101', lessonNumber: 1, slide: -1 });
    assert.equal(neg.status, 400);

    const unknown = await req(port, 'POST', '/progress/slide', { userId: 'u1', courseId: 'nope', lessonNumber: 1, slide: 0 });
    assert.equal(unknown.status, 404);

    const oob = await req(port, 'GET', '/resume/u1/genai-101/99');
    assert.equal(oob.status, 404);
  } finally {
    server.close();
  }
});
