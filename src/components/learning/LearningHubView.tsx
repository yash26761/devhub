import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  learningRepository,
  type PathDeleteMode,
} from '../../repositories/learningRepository';
import { noteRepository } from '../../repositories/noteRepository';
import type {
  Course,
  LearningDailyGoal,
  LearningPath,
  LearningStudyLog,
  Lesson,
  LessonStatus,
  ResourceBookmark,
} from '../../types/learning';
import {
  calculateCourseProgress,
  calculateDailyLearningSummary,
  calculatePathProgress,
  DEFAULT_LEARNING_GOAL,
  filterBookmarks,
  LESSON_STATUSES,
  parseAndValidateLearningBackup,
  serializeLearningBackup,
} from '../../utils/learningHelpers';
import { isSafeHttpUrl } from '../../utils/markdown';
import { getLocalIsoDate } from '../../utils/projectHelpers';
import { parseTagsInput } from '../../utils/snippetHelpers';
import { Card } from '../Card';
import { CopyButton } from '../CopyButton';
import { EmptyState } from '../EmptyState';
import { NavIcon } from '../Icons';
import styles from './LearningHub.module.css';

type HubTab = 'paths' | 'progress' | 'bookmarks';

interface BannerState {
  type: 'success' | 'error';
  text: string;
}

export function LearningHubView() {
  const [todayKey] = useState(() => getLocalIsoDate());
  const [activeTab, setActiveTab] = useState<HubTab>('paths');
  const [isLoading, setIsLoading] = useState(true);
  const [banner, setBanner] = useState<BannerState | null>(null);

  const [paths, setPaths] = useState<LearningPath[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [studyLogs, setStudyLogs] = useState<LearningStudyLog[]>([]);
  const [goal, setGoal] = useState<LearningDailyGoal | null>(null);
  const [bookmarks, setBookmarks] = useState<ResourceBookmark[]>([]);

  // Path form
  const [pathTitle, setPathTitle] = useState('');
  const [pathTopic, setPathTopic] = useState('');
  const [pathDesc, setPathDesc] = useState('');
  const [confirmDeletePathId, setConfirmDeletePathId] = useState<string | null>(
    null,
  );

  // Course form
  const [coursePathId, setCoursePathId] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [courseDesc, setCourseDesc] = useState('');
  const [courseTags, setCourseTags] = useState('');
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState<
    string | null
  >(null);

  // Lesson inline input per course
  const [lessonTitleByCourse, setLessonTitleByCourse] = useState<
    Record<string, string>
  >({});

  // Daily goal & study log forms
  const [targetLessonsInput, setTargetLessonsInput] = useState(
    DEFAULT_LEARNING_GOAL.targetLessons,
  );
  const [targetMinutesInput, setTargetMinutesInput] = useState(
    DEFAULT_LEARNING_GOAL.targetMinutes,
  );
  const [logCourseId, setLogCourseId] = useState('');
  const [logTopic, setLogTopic] = useState('');
  const [logMinutes, setLogMinutes] = useState(30);

  // Bookmarks form & filters
  const [bmTitle, setBmTitle] = useState('');
  const [bmUrl, setBmUrl] = useState('');
  const [bmDesc, setBmDesc] = useState('');
  const [bmTags, setBmTags] = useState('');
  const [bmQuery, setBmQuery] = useState('');
  const [bmTagFilter, setBmTagFilter] = useState('all');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [
          loadedPaths,
          loadedCourses,
          loadedLessons,
          loadedLogs,
          loadedGoal,
          loadedBookmarks,
        ] = await Promise.all([
          learningRepository.getPaths(),
          learningRepository.getCourses(),
          learningRepository.getLessons(),
          learningRepository.getStudyLogs(),
          learningRepository.getGoal(todayKey),
          learningRepository.getBookmarks(),
        ]);
        if (!cancelled) {
          setPaths(loadedPaths);
          setCourses(loadedCourses);
          setLessons(loadedLessons);
          setStudyLogs(loadedLogs);
          setGoal(loadedGoal);
          if (loadedGoal) {
            setTargetLessonsInput(loadedGoal.targetLessons);
            setTargetMinutesInput(loadedGoal.targetMinutes);
          }
          setBookmarks(loadedBookmarks);
        }
      } catch (err) {
        if (!cancelled) {
          setBanner({
            type: 'error',
            text:
              err instanceof Error
                ? err.message
                : 'Failed to load Learning Hub data from IndexedDB.',
          });
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [todayKey]);

  const handleCreatePath = async (event: FormEvent) => {
    event.preventDefault();
    if (!pathTitle.trim()) {
      setBanner({ type: 'error', text: 'Learning path title is required.' });
      return;
    }
    try {
      const created = await learningRepository.createPath({
        title: pathTitle,
        topic: pathTopic || 'General',
        description: pathDesc,
      });
      setPaths((prev) => [created, ...prev]);
      setPathTitle('');
      setPathTopic('');
      setPathDesc('');
      setBanner({ type: 'success', text: 'Learning path created.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to create path.',
      });
    }
  };

  const handleDeletePath = async (pathId: string, mode: PathDeleteMode) => {
    try {
      await learningRepository.deletePath(pathId, mode);
      setPaths((prev) => prev.filter((p) => p.id !== pathId));
      if (mode === 'unlink') {
        setCourses((prev) =>
          prev.map((c) =>
            c.pathId === pathId ? { ...c, pathId: undefined } : c,
          ),
        );
      } else {
        const removedCourseIds = new Set(
          courses.filter((c) => c.pathId === pathId).map((c) => c.id),
        );
        setCourses((prev) => prev.filter((c) => c.pathId !== pathId));
        setLessons((prev) =>
          prev.filter((l) => !removedCourseIds.has(l.courseId)),
        );
      }
      setConfirmDeletePathId(null);
      setBanner({
        type: 'success',
        text:
          mode === 'unlink'
            ? 'Learning path deleted; courses retained.'
            : 'Learning path and its courses/lessons deleted.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete path.',
      });
    }
  };

  const handleCreateCourse = async (event: FormEvent) => {
    event.preventDefault();
    if (!courseTitle.trim()) {
      setBanner({ type: 'error', text: 'Course title is required.' });
      return;
    }
    try {
      const created = await learningRepository.createCourse({
        pathId: coursePathId || undefined,
        title: courseTitle,
        description: courseDesc,
        tags: parseTagsInput(courseTags),
      });
      setCourses((prev) => [created, ...prev]);
      setCourseTitle('');
      setCourseDesc('');
      setCourseTags('');
      setBanner({ type: 'success', text: 'Course created.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to create course.',
      });
    }
  };

  const handleDeleteCourse = async (courseId: string) => {
    try {
      const removedLessonIds = await learningRepository.deleteCourse(courseId);
      const removedSet = new Set(removedLessonIds);
      setCourses((prev) => prev.filter((c) => c.id !== courseId));
      setLessons((prev) => prev.filter((l) => !removedSet.has(l.id)));
      setConfirmDeleteCourseId(null);
      setBanner({ type: 'success', text: 'Course and its lessons deleted.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete course.',
      });
    }
  };

  const handleAddLesson = async (courseId: string) => {
    const title = (lessonTitleByCourse[courseId] ?? '').trim();
    if (!title) {
      return;
    }
    try {
      const created = await learningRepository.createLesson({
        courseId,
        title,
        status: 'Not Started',
      });
      setLessons((prev) => [...prev, created]);
      setLessonTitleByCourse((prev) => ({ ...prev, [courseId]: '' }));
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to add lesson.',
      });
    }
  };

  const handleLessonStatusChange = async (
    lessonId: string,
    status: LessonStatus,
  ) => {
    try {
      const updated = await learningRepository.updateLesson(lessonId, {
        status,
      });
      setLessons((prev) =>
        prev.map((l) => (l.id === updated.id ? updated : l)),
      );
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Failed to update lesson status.',
      });
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    try {
      await learningRepository.deleteLesson(lessonId);
      setLessons((prev) => prev.filter((l) => l.id !== lessonId));
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete lesson.',
      });
    }
  };

  const handleCreateStudyNote = async (
    title: string,
    tags: readonly string[],
    contextBody: string,
  ) => {
    try {
      await noteRepository.create({
        title: `Study Note: ${title}`,
        content: `# ${title}\n\n${contextBody}\n\n## Key Takeaways\n- `,
        folder: 'Learning',
        tags: ['learning', ...tags],
        isPinned: false,
        isFavorite: false,
      });
      setBanner({
        type: 'success',
        text: `Created study note "${title}" in Developer Notes.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Failed to create study note in Developer Notes.',
      });
    }
  };

  const handleSaveGoal = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const saved = await learningRepository.saveGoal(
        todayKey,
        targetLessonsInput,
        targetMinutesInput,
      );
      setGoal(saved);
      setTargetLessonsInput(saved.targetLessons);
      setTargetMinutesInput(saved.targetMinutes);
      setBanner({ type: 'success', text: 'Daily learning goal saved.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save goal.',
      });
    }
  };

  const handleLogStudy = async (event: FormEvent) => {
    event.preventDefault();
    if (!logTopic.trim()) {
      setBanner({ type: 'error', text: 'Enter a study topic or note.' });
      return;
    }
    try {
      const created = await learningRepository.logStudySession({
        courseId: logCourseId || undefined,
        topic: logTopic,
        minutes: logMinutes,
        dateKey: todayKey,
      });
      setStudyLogs((prev) => [created, ...prev]);
      setLogTopic('');
      setBanner({
        type: 'success',
        text: `Logged ${created.minutes}m study session.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to log study session.',
      });
    }
  };

  const handleAddBookmark = async (event: FormEvent) => {
    event.preventDefault();
    if (!bmTitle.trim()) {
      setBanner({ type: 'error', text: 'Bookmark title is required.' });
      return;
    }
    if (!isSafeHttpUrl(bmUrl)) {
      setBanner({
        type: 'error',
        text: 'Enter a valid http:// or https:// URL.',
      });
      return;
    }
    try {
      const created = await learningRepository.createBookmark({
        title: bmTitle,
        url: bmUrl,
        description: bmDesc,
        tags: parseTagsInput(bmTags),
      });
      setBookmarks((prev) => [created, ...prev]);
      setBmTitle('');
      setBmUrl('');
      setBmDesc('');
      setBmTags('');
      setBanner({ type: 'success', text: 'Resource bookmark saved.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save bookmark.',
      });
    }
  };

  const handleDeleteBookmark = async (id: string) => {
    try {
      await learningRepository.deleteBookmark(id);
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to delete bookmark.',
      });
    }
  };

  const handleExport = async () => {
    const json = serializeLearningBackup({
      paths,
      courses,
      lessons,
      studyLogs,
      goals: await learningRepository.getGoals(),
      bookmarks,
    });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `devhub-learning-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setBanner({ type: 'success', text: 'Learning Hub backup exported.' });
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const parsed = parseAndValidateLearningBackup(await file.text());
      if (!parsed.ok) {
        setBanner({ type: 'error', text: parsed.error });
        return;
      }
      const summary = await learningRepository.importBackup(parsed.payload);
      const [p, c, l, s, g, b] = await Promise.all([
        learningRepository.getPaths(),
        learningRepository.getCourses(),
        learningRepository.getLessons(),
        learningRepository.getStudyLogs(),
        learningRepository.getGoal(todayKey),
        learningRepository.getBookmarks(),
      ]);
      setPaths(p);
      setCourses(c);
      setLessons(l);
      setStudyLogs(s);
      setGoal(g);
      setBookmarks(b);
      setBanner({
        type: 'success',
        text: `Imported ${summary.addedCount} record(s); skipped ${summary.skippedCount} existing.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to import backup file.',
      });
    }
  };

  const dailySummary = useMemo(
    () => calculateDailyLearningSummary(lessons, studyLogs, goal, todayKey),
    [lessons, studyLogs, goal, todayKey],
  );

  const availableBookmarkTags = useMemo(() => {
    const set = new Set<string>();
    for (const b of bookmarks) {
      for (const t of b.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [bookmarks]);

  const filteredBookmarks = useMemo(
    () => filterBookmarks(bookmarks, bmQuery, bmTagFilter),
    [bookmarks, bmQuery, bmTagFilter],
  );

  const pathTitleById = useMemo(
    () => new Map(paths.map((p) => [p.id, p.title])),
    [paths],
  );

  return (
    <div className={styles.hub}>
      <header className={styles.headerRow}>
        <div>
          <h2 className={styles.heading}>Learning Hub</h2>
          <p className={styles.subheading}>
            Learning paths, courses, lessons, study logs, streaks, and curated
            bookmarks.
          </p>
        </div>

        <div className={styles.actions}>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={handleImportFile}
          />
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => fileInputRef.current?.click()}
          >
            Import JSON
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => void handleExport()}
          >
            Export JSON
          </button>
        </div>
      </header>

      {banner && (
        <div
          role="status"
          className={
            banner.type === 'success' ? styles.bannerSuccess : styles.bannerError
          }
        >
          <span>{banner.text}</span>
          <button
            type="button"
            className={styles.dismissBtn}
            onClick={() => setBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <div className={styles.tabBar} role="tablist" aria-label="Learning Hub views">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'paths'}
          className={`${styles.tabBtn} ${activeTab === 'paths' ? styles.tabBtnActive : ''}`}
          onClick={() => setActiveTab('paths')}
        >
          Paths & Courses ({courses.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'progress'}
          className={`${styles.tabBtn} ${activeTab === 'progress' ? styles.tabBtnActive : ''}`}
          onClick={() => setActiveTab('progress')}
        >
          Daily Progress ({dailySummary.streakDays}d streak)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'bookmarks'}
          className={`${styles.tabBtn} ${activeTab === 'bookmarks' ? styles.tabBtnActive : ''}`}
          onClick={() => setActiveTab('bookmarks')}
        >
          Resource Bookmarks ({bookmarks.length})
        </button>
      </div>

      {isLoading ? (
        <Card>
          <p className={styles.subheading}>Loading Learning Hub...</p>
        </Card>
      ) : activeTab === 'paths' ? (
        <>
          <div className={styles.twoCol}>
            <Card title="New Learning Path" subtitle="Organize by topic or skill">
              <form className={styles.formGrid} onSubmit={handleCreatePath}>
                <div className={styles.field}>
                  <label htmlFor="lh-path-title" className={styles.label}>
                    Path Title *
                  </label>
                  <input
                    id="lh-path-title"
                    type="text"
                    className={styles.input}
                    placeholder="e.g. Distributed Systems"
                    value={pathTitle}
                    onChange={(e) => setPathTitle(e.target.value)}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="lh-path-topic" className={styles.label}>
                    Topic / Skill
                  </label>
                  <input
                    id="lh-path-topic"
                    type="text"
                    className={styles.input}
                    placeholder="e.g. Architecture"
                    value={pathTopic}
                    onChange={(e) => setPathTopic(e.target.value)}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="lh-path-desc" className={styles.label}>
                    Description
                  </label>
                  <input
                    id="lh-path-desc"
                    type="text"
                    className={styles.input}
                    placeholder="Target skills and outcomes"
                    value={pathDesc}
                    onChange={(e) => setPathDesc(e.target.value)}
                  />
                </div>
                <div>
                  <button type="submit" className={styles.primaryBtn}>
                    Create Path
                  </button>
                </div>
              </form>
            </Card>

            <Card title="New Course" subtitle="Optionally link to a learning path">
              <form className={styles.formGrid} onSubmit={handleCreateCourse}>
                <div className={styles.field}>
                  <label htmlFor="lh-course-title" className={styles.label}>
                    Course Title *
                  </label>
                  <input
                    id="lh-course-title"
                    type="text"
                    className={styles.input}
                    placeholder="e.g. Raft Consensus"
                    value={courseTitle}
                    onChange={(e) => setCourseTitle(e.target.value)}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="lh-course-path" className={styles.label}>
                    Learning Path
                  </label>
                  <select
                    id="lh-course-path"
                    className={styles.select}
                    value={coursePathId}
                    onChange={(e) => setCoursePathId(e.target.value)}
                  >
                    <option value="">Standalone course</option>
                    {paths.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.field}>
                  <label htmlFor="lh-course-tags" className={styles.label}>
                    Tags (comma-separated)
                  </label>
                  <input
                    id="lh-course-tags"
                    type="text"
                    className={styles.input}
                    placeholder="e.g. consensus, backend"
                    value={courseTags}
                    onChange={(e) => setCourseTags(e.target.value)}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="lh-course-desc" className={styles.label}>
                    Description
                  </label>
                  <input
                    id="lh-course-desc"
                    type="text"
                    className={styles.input}
                    placeholder="Course summary"
                    value={courseDesc}
                    onChange={(e) => setCourseDesc(e.target.value)}
                  />
                </div>
                <div>
                  <button type="submit" className={styles.primaryBtn}>
                    Create Course
                  </button>
                </div>
              </form>
            </Card>
          </div>

          <Card title="Learning Paths" subtitle={`${paths.length} paths`}>
            {paths.length === 0 ? (
              <EmptyState
                icon={<NavIcon id="learning" size={18} />}
                title="No learning paths yet"
                description="Create a learning path above to group courses by topic or skill."
              />
            ) : (
              <div className={styles.list}>
                {paths.map((path) => {
                  const progress = calculatePathProgress(
                    path.id,
                    courses,
                    lessons,
                  );
                  return (
                    <div key={path.id} className={styles.itemCard}>
                      <div className={styles.itemTop}>
                        <div>
                          <div className={styles.itemTitle}>{path.title}</div>
                          {path.description && (
                            <p className={styles.subheading}>
                              {path.description}
                            </p>
                          )}
                        </div>
                        <div className={styles.actions}>
                          <span
                            className={`${styles.badge} ${styles.badgeAccent}`}
                          >
                            {path.topic}
                          </span>
                          <button
                            type="button"
                            className={styles.dangerBtn}
                            onClick={() => setConfirmDeletePathId(path.id)}
                          >
                            Delete Path
                          </button>
                        </div>
                      </div>

                      {confirmDeletePathId === path.id && (
                        <div className={styles.confirmBox} role="alert">
                          <span>
                            Delete &ldquo;{path.title}&rdquo;? Choose how to
                            handle linked courses:
                          </span>
                          <div className={styles.actions}>
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              onClick={() =>
                                void handleDeletePath(path.id, 'unlink')
                              }
                            >
                              Keep Courses (Unlink)
                            </button>
                            <button
                              type="button"
                              className={styles.dangerBtn}
                              onClick={() =>
                                void handleDeletePath(path.id, 'cascade')
                              }
                            >
                              Delete Courses & Lessons
                            </button>
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              onClick={() => setConfirmDeletePathId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      <div className={styles.progressBlock}>
                        <div className={styles.progressMeta}>
                          <span>
                            {progress.completed} / {progress.total} lessons
                            completed
                          </span>
                          <span>{progress.percentage}%</span>
                        </div>
                        <div className={styles.progressTrack}>
                          <div
                            className={styles.progressFill}
                            style={{ width: `${progress.percentage}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card title="Courses & Lessons" subtitle={`${courses.length} courses`}>
            {courses.length === 0 ? (
              <EmptyState
                icon={<NavIcon id="learning" size={18} />}
                title="No courses yet"
                description="Create a course above to start adding lessons and tracking progress."
              />
            ) : (
              <div className={styles.list}>
                {courses.map((course) => {
                  const courseLessons = lessons.filter(
                    (l) => l.courseId === course.id,
                  );
                  const progress = calculateCourseProgress(courseLessons);
                  const pathTitle = course.pathId
                    ? pathTitleById.get(course.pathId)
                    : undefined;

                  return (
                    <div key={course.id} className={styles.itemCard}>
                      <div className={styles.itemTop}>
                        <div>
                          <div className={styles.itemTitle}>{course.title}</div>
                          {course.description && (
                            <p className={styles.subheading}>
                              {course.description}
                            </p>
                          )}
                        </div>
                        <div className={styles.actions}>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={() =>
                              void handleCreateStudyNote(
                                course.title,
                                course.tags,
                                course.description || 'Course study notes.',
                              )
                            }
                          >
                            Create Study Note
                          </button>
                          <button
                            type="button"
                            className={styles.dangerBtn}
                            onClick={() => setConfirmDeleteCourseId(course.id)}
                          >
                            Delete Course
                          </button>
                        </div>
                      </div>

                      {confirmDeleteCourseId === course.id && (
                        <div className={styles.confirmBox} role="alert">
                          <span>
                            Delete &ldquo;{course.title}&rdquo; and its{' '}
                            {courseLessons.length} lesson(s)?
                          </span>
                          <div className={styles.actions}>
                            <button
                              type="button"
                              className={styles.dangerBtn}
                              onClick={() => void handleDeleteCourse(course.id)}
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              onClick={() => setConfirmDeleteCourseId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      <div className={styles.badgeRow}>
                        {pathTitle && (
                          <span
                            className={`${styles.badge} ${styles.badgeAccent}`}
                          >
                            {pathTitle}
                          </span>
                        )}
                        {course.tags.map((tag) => (
                          <span key={tag} className={styles.badge}>
                            #{tag}
                          </span>
                        ))}
                      </div>

                      <div className={styles.progressBlock}>
                        <div className={styles.progressMeta}>
                          <span>
                            Course progress: {progress.completed}/
                            {progress.total}
                          </span>
                          <span>{progress.percentage}%</span>
                        </div>
                        <div className={styles.progressTrack}>
                          <div
                            className={styles.progressFill}
                            style={{ width: `${progress.percentage}%` }}
                          />
                        </div>
                      </div>

                      <div className={styles.actions}>
                        <input
                          type="text"
                          className={styles.input}
                          style={{ flex: 1 }}
                          placeholder="Add a lesson title..."
                          aria-label={`New lesson for ${course.title}`}
                          value={lessonTitleByCourse[course.id] ?? ''}
                          onChange={(e) =>
                            setLessonTitleByCourse((prev) => ({
                              ...prev,
                              [course.id]: e.target.value,
                            }))
                          }
                        />
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => void handleAddLesson(course.id)}
                        >
                          Add Lesson
                        </button>
                      </div>

                      {courseLessons.length > 0 && (
                        <div className={styles.list}>
                          {courseLessons.map((lesson) => (
                            <div key={lesson.id} className={styles.lessonRow}>
                              <span>
                                {lesson.title}
                                {lesson.dateKey ? ` · ${lesson.dateKey}` : ''}
                              </span>
                              <div className={styles.actions}>
                                <select
                                  aria-label={`Status for ${lesson.title}`}
                                  className={styles.select}
                                  style={{ width: '138px' }}
                                  value={lesson.status}
                                  onChange={(e) =>
                                    void handleLessonStatusChange(
                                      lesson.id,
                                      e.target.value as LessonStatus,
                                    )
                                  }
                                >
                                  {LESSON_STATUSES.map((s) => (
                                    <option key={s} value={s}>
                                      {s}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  className={styles.secondaryBtn}
                                  onClick={() =>
                                    void handleCreateStudyNote(
                                      `${course.title} — ${lesson.title}`,
                                      course.tags,
                                      `Lesson notes for ${lesson.title}.`,
                                    )
                                  }
                                >
                                  Study Note
                                </button>
                                <button
                                  type="button"
                                  className={styles.dangerBtn}
                                  onClick={() =>
                                    void handleDeleteLesson(lesson.id)
                                  }
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </>
      ) : activeTab === 'progress' ? (
        <>
          <div className={styles.threeCol}>
            <div className={styles.statTile}>
              <span className={styles.label}>Learning Streak</span>
              <span className={styles.statValue}>
                {dailySummary.streakDays} day
                {dailySummary.streakDays === 1 ? '' : 's'}
              </span>
            </div>
            <div className={styles.statTile}>
              <span className={styles.label}>Lessons Completed Today</span>
              <span className={styles.statValue}>
                {dailySummary.completedLessonsToday}
              </span>
            </div>
            <div className={styles.statTile}>
              <span className={styles.label}>Actual Study Time Today</span>
              <span className={styles.statValue}>
                {dailySummary.studyMinutesToday}m
              </span>
            </div>
          </div>

          <div className={styles.twoCol}>
            <Card title="Daily Learning Goals" subtitle={`Today · ${todayKey}`}>
              <div className={styles.progressBlock}>
                <div className={styles.progressMeta}>
                  <span>
                    Lessons: {dailySummary.completedLessonsToday} /{' '}
                    {dailySummary.targetLessons}
                  </span>
                  <span>{dailySummary.lessonProgressPercent}%</span>
                </div>
                <div className={styles.progressTrack}>
                  <div
                    className={styles.progressFill}
                    style={{ width: `${dailySummary.lessonProgressPercent}%` }}
                  />
                </div>
              </div>

              <div className={styles.progressBlock}>
                <div className={styles.progressMeta}>
                  <span>
                    Study Minutes: {dailySummary.studyMinutesToday}m /{' '}
                    {dailySummary.targetMinutes}m
                  </span>
                  <span>{dailySummary.minutesProgressPercent}%</span>
                </div>
                <div className={styles.progressTrack}>
                  <div
                    className={styles.progressFill}
                    style={{ width: `${dailySummary.minutesProgressPercent}%` }}
                  />
                </div>
              </div>

              <form onSubmit={handleSaveGoal} className={styles.twoCol}>
                <div className={styles.field}>
                  <label htmlFor="lh-goal-lessons" className={styles.label}>
                    Target Lessons
                  </label>
                  <input
                    id="lh-goal-lessons"
                    type="number"
                    min={1}
                    max={50}
                    className={styles.input}
                    value={targetLessonsInput}
                    onChange={(e) =>
                      setTargetLessonsInput(
                        Number.parseInt(e.target.value, 10) || 1,
                      )
                    }
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="lh-goal-minutes" className={styles.label}>
                    Target Minutes
                  </label>
                  <input
                    id="lh-goal-minutes"
                    type="number"
                    min={5}
                    max={1440}
                    className={styles.input}
                    value={targetMinutesInput}
                    onChange={(e) =>
                      setTargetMinutesInput(
                        Number.parseInt(e.target.value, 10) || 5,
                      )
                    }
                  />
                </div>
                <div>
                  <button type="submit" className={styles.secondaryBtn}>
                    Save Daily Goal
                  </button>
                </div>
              </form>
            </Card>

            <Card
              title="Log Study Session"
              subtitle="Record actual study minutes"
            >
              <form onSubmit={handleLogStudy} className={styles.formGrid}>
                <div className={styles.field}>
                  <label htmlFor="lh-log-topic" className={styles.label}>
                    Study Topic *
                  </label>
                  <input
                    id="lh-log-topic"
                    type="text"
                    className={styles.input}
                    placeholder="e.g. Practiced TypeScript mapped types"
                    value={logTopic}
                    onChange={(e) => setLogTopic(e.target.value)}
                  />
                </div>
                <div className={styles.twoCol}>
                  <div className={styles.field}>
                    <label htmlFor="lh-log-course" className={styles.label}>
                      Course (optional)
                    </label>
                    <select
                      id="lh-log-course"
                      className={styles.select}
                      value={logCourseId}
                      onChange={(e) => setLogCourseId(e.target.value)}
                    >
                      <option value="">General study</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="lh-log-min" className={styles.label}>
                      Actual Minutes
                    </label>
                    <input
                      id="lh-log-min"
                      type="number"
                      min={1}
                      max={600}
                      className={styles.input}
                      value={logMinutes}
                      onChange={(e) =>
                        setLogMinutes(
                          Number.parseInt(e.target.value, 10) || 1,
                        )
                      }
                    />
                  </div>
                </div>
                <div>
                  <button type="submit" className={styles.primaryBtn}>
                    Log Study Time
                  </button>
                </div>
              </form>
            </Card>
          </div>

          <Card title="Recent Study Logs" subtitle={`${studyLogs.length} entries`}>
            {studyLogs.length === 0 ? (
              <EmptyState
                icon={<NavIcon id="learning" size={18} />}
                title="No study sessions logged yet"
                description="Log actual study minutes above to build your streak and daily progress."
              />
            ) : (
              <div className={styles.list}>
                {[...studyLogs]
                  .sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))
                  .slice(0, 10)
                  .map((log) => (
                    <div key={log.id} className={styles.lessonRow}>
                      <span>{log.topic}</span>
                      <div className={styles.actions}>
                        <span className={styles.badge}>{log.minutes}m</span>
                        <span className={styles.badge}>{log.dateKey}</span>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </Card>
        </>
      ) : (
        <>
          <Card title="Add Resource Bookmark" subtitle="HTTP/HTTPS links only">
            <form onSubmit={handleAddBookmark} className={styles.formGrid}>
              <div className={styles.twoCol}>
                <div className={styles.field}>
                  <label htmlFor="lh-bm-title" className={styles.label}>
                    Title *
                  </label>
                  <input
                    id="lh-bm-title"
                    type="text"
                    className={styles.input}
                    placeholder="e.g. MDN IndexedDB Guide"
                    value={bmTitle}
                    onChange={(e) => setBmTitle(e.target.value)}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="lh-bm-url" className={styles.label}>
                    URL *
                  </label>
                  <input
                    id="lh-bm-url"
                    type="url"
                    className={styles.input}
                    placeholder="https://developer.mozilla.org/..."
                    value={bmUrl}
                    onChange={(e) => setBmUrl(e.target.value)}
                  />
                </div>
              </div>
              <div className={styles.twoCol}>
                <div className={styles.field}>
                  <label htmlFor="lh-bm-desc" className={styles.label}>
                    Description
                  </label>
                  <input
                    id="lh-bm-desc"
                    type="text"
                    className={styles.input}
                    placeholder="Why this resource is useful"
                    value={bmDesc}
                    onChange={(e) => setBmDesc(e.target.value)}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="lh-bm-tags" className={styles.label}>
                    Tags (comma-separated)
                  </label>
                  <input
                    id="lh-bm-tags"
                    type="text"
                    className={styles.input}
                    placeholder="e.g. docs, storage"
                    value={bmTags}
                    onChange={(e) => setBmTags(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <button type="submit" className={styles.primaryBtn}>
                  Save Bookmark
                </button>
              </div>
            </form>
          </Card>

          <Card title="Saved Bookmarks" subtitle={`${filteredBookmarks.length} shown`}>
            <div className={styles.twoCol}>
              <input
                type="search"
                className={styles.input}
                placeholder="Search bookmarks..."
                aria-label="Search bookmarks"
                value={bmQuery}
                onChange={(e) => setBmQuery(e.target.value)}
              />
              <select
                className={styles.select}
                aria-label="Filter bookmarks by tag"
                value={bmTagFilter}
                onChange={(e) => setBmTagFilter(e.target.value)}
              >
                <option value="all">All tags</option>
                {availableBookmarkTags.map((t) => (
                  <option key={t} value={t}>
                    #{t}
                  </option>
                ))}
              </select>
            </div>

            {filteredBookmarks.length === 0 ? (
              <EmptyState
                icon={<NavIcon id="learning" size={18} />}
                title="No bookmarks found"
                description="Save an HTTP/HTTPS learning resource above or adjust your filter."
              />
            ) : (
              <div className={styles.list}>
                {filteredBookmarks.map((bm) => (
                  <div key={bm.id} className={styles.itemCard}>
                    <div className={styles.itemTop}>
                      <div>
                        <div className={styles.itemTitle}>{bm.title}</div>
                        <a
                          href={bm.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.link}
                        >
                          {bm.url}
                        </a>
                        {bm.description && (
                          <p className={styles.subheading}>{bm.description}</p>
                        )}
                      </div>
                      <div className={styles.actions}>
                        <CopyButton value={bm.url} label="Copy URL" />
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          onClick={() => void handleDeleteBookmark(bm.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    {bm.tags.length > 0 && (
                      <div className={styles.badgeRow}>
                        {bm.tags.map((t) => (
                          <span key={t} className={styles.badge}>
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
