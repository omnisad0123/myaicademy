/**
 * Optional stretch (6.3): for each lesson compute the 2 most similar other
 * lessons using TF-IDF cosine similarity over transcripts. No external API.
 */

function tokenize(text) {
  return (text.toLowerCase().match(/[a-z][a-z']+/g) || []).filter((w) => w.length > 2);
}

const STOP = new Set(
  'the a an and or but of to in on for with that this it is are be as you your we our they their can will not into from at by your they them'.split(
    ' '
  )
);

export function relatedLessons(lessons) {
  const docs = lessons.map((l) => tokenize(l.transcript).filter((w) => !STOP.has(w)));

  // Document frequency.
  const df = new Map();
  docs.forEach((doc) => {
    new Set(doc).forEach((w) => df.set(w, (df.get(w) || 0) + 1));
  });
  const N = docs.length;

  // TF-IDF vectors.
  const vectors = docs.map((doc) => {
    const tf = new Map();
    doc.forEach((w) => tf.set(w, (tf.get(w) || 0) + 1));
    const vec = new Map();
    tf.forEach((count, w) => {
      const idf = Math.log(N / (df.get(w) || 1));
      vec.set(w, (count / doc.length) * idf);
    });
    return vec;
  });

  const dot = (a, b) => {
    let s = 0;
    const [small, big] = a.size < b.size ? [a, b] : [b, a];
    small.forEach((v, k) => {
      if (big.has(k)) s += v * big.get(k);
    });
    return s;
  };
  const norm = (v) => Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0)) || 1;

  return lessons.map((lesson, i) => {
    const scores = lessons
      .map((other, j) => ({
        lessonId: other.id,
        score: i === j ? -1 : dot(vectors[i], vectors[j]) / (norm(vectors[i]) * norm(vectors[j])),
      }))
      .filter((x) => x.score >= 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map((x) => x.lessonId);
    return { lessonId: lesson.id, related: scores };
  });
}
