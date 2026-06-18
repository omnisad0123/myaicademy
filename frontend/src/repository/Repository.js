/**
 * Repository interface (F4).
 *
 * The UI talks to THIS contract only — never to SimulatedApi or localStorage
 * directly. Two concerns live behind it:
 *   (a) durable local persistence (localStorage) — survives app restart (F3)
 *   (b) a SimulatedApi standing in for a future backend (latency + failures)
 *
 * Methods (all async):
 *   load(): Promise<{ courses, lessons, enriched, progress }>
 *     Fetches bundled content through the simulated API (drives skeletons and
 *     the retry path) and merges in the durable local progress.
 *
 *   getProgress(): { completed:number[], slides:Record<number,number> }
 *     Synchronous read of the in-memory/local progress snapshot.
 *
 *   saveSlide(lessonNumber, slide): Promise<void>
 *     Writes a resume point. Persists locally immediately (durability) and
 *     pushes to the simulated API (logged; may fail -> quiet background retry).
 *
 *   completeLesson(lessonNumber): Promise<void>
 *     Marks complete + clears the lesson's saved slide.
 *
 * A concrete implementation is LocalRepository.
 */
export {};
