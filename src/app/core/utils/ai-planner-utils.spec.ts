import demo from '../../../assets/mock-data/assistant-demo.json';
import { Library, PlannerSettings, RecommendationPreferences, Subject, WeekPlan } from '../models';
import { addDays } from './date';
import { matchDemoTopic } from './demo-assistant';
import { rankLibraries, scoreLibrary } from './recommendation';
import { parseInline, parseRichText } from './rich-text';
import { allocateBlocks, generateWeekSessions, goalProgress, mergeRebuiltWeek, weekStartOf } from './study-scheduler';

describe('parseRichText', () => {
  it('parses headings, lists, paragraphs and inline styles', () => {
    const blocks = parseRichText('## Title\n\nIntro **bold** and `code`.\n\n- one\n- two\n\n1. first\n2. second');
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'paragraph', 'bullets', 'numbered']);
    expect(parseInline('a **b** `c`')).toEqual([{ text: 'a ' }, { text: 'b', bold: true }, { text: ' ' }, { text: 'c', code: true }]);
  });

  it('keeps markup as plain text', () => {
    const blocks = parseRichText('<img src=x onerror=alert(1)>');
    expect(blocks).toEqual([{ kind: 'paragraph', segments: [{ text: '<img src=x onerror=alert(1)>' }] }]);
  });
});

describe('matchDemoTopic', () => {
  it('matches questions to prewritten topics or returns null', () => {
    expect(matchDemoTopic('How do I make a timetable?', demo.topics)?.id).toBe('timetable');
    expect(matchDemoTopic('I keep forgetting what I revise', demo.topics)?.id).toBe('revision');
    expect(matchDemoTopic('What is the capital of Peru?', demo.topics)).toBeNull();
  });
});

describe('study scheduler', () => {
  const subjects: Subject[] = [
    { id: 'a', name: 'Polity', weeklyHours: 6, priority: 'high', color: '#000' },
    { id: 'b', name: 'History', weeklyHours: 6, priority: 'medium', color: '#000' },
    { id: 'c', name: 'CSAT', weeklyHours: 6, priority: 'low', color: '#000' },
  ];
  const settings: PlannerSettings = { dailyHours: 3, startTime: '08:00', restDay: 'sun', blockMinutes: 60, breakMinutes: 10 };

  it('finds the Monday of a week', () => {
    expect(weekStartOf('2026-12-22')).toBe('2026-12-21'); // Tuesday → Monday
    expect(weekStartOf('2026-12-27')).toBe('2026-12-21'); // Sunday → Monday
  });

  it('scales subjects down by priority when time is short', () => {
    const blocks = allocateBlocks(subjects, 12, 60);
    expect([...blocks.values()].reduce((a, b) => a + b, 0)).toBe(12);
    expect(blocks.get('a')).toBeGreaterThanOrEqual(blocks.get('c') ?? 0);
  });

  it('builds a timetable within daily limits, skipping the rest day', () => {
    const sessions = generateWeekSessions(subjects, settings, '2026-12-21');
    expect(sessions).toHaveLength(18); // 6 days × 3 blocks, fully used
    expect(sessions.some((s) => s.date === '2026-12-27')).toBe(false);
    const monday = sessions.filter((s) => s.date === '2026-12-21');
    expect(monday.map((s) => s.start)).toEqual(['08:00', '09:10', '10:20']);
    for (let i = 1; i < monday.length; i++) expect(monday[i].subjectId).not.toBe(monday[i - 1].subjectId);
    expect(generateWeekSessions(subjects, settings, '2026-12-21')).toEqual(sessions);
  });

  it('keeps past days and completed sessions when rebuilding', () => {
    const today = '2026-12-23';
    const old: WeekPlan = {
      weekStart: '2026-12-21',
      generatedBy: 'scheduler',
      generatedAt: '',
      sessions: generateWeekSessions(subjects, settings, '2026-12-21').map((s) => ({ ...s, done: s.id === '2026-12-23-0' })),
    };
    const rebuilt: WeekPlan = { ...old, sessions: generateWeekSessions([subjects[0]], settings, '2026-12-21') };
    const merged = mergeRebuiltWeek(old, rebuilt, today);
    expect(merged.sessions.filter((s) => s.date < today)).toEqual(old.sessions.filter((s) => s.date < today));
    expect(merged.sessions.find((s) => s.id === '2026-12-23-0')?.done).toBe(true);
    expect(merged.sessions.filter((s) => s.date > today).every((s) => s.subjectId === 'a')).toBe(true);
    expect(new Set(merged.sessions.map((s) => s.id)).size).toBe(merged.sessions.length);
  });

  it('measures goal progress from completed sessions', () => {
    const week: WeekPlan = {
      weekStart: '2026-12-21',
      generatedBy: 'scheduler',
      generatedAt: '',
      sessions: generateWeekSessions(subjects, settings, '2026-12-21').map((s, i) => ({ ...s, done: i < 6 })),
    };
    expect(goalProgress({ id: 'g', title: '', kind: 'weekly-hours', target: 12 }, week, subjects).percent).toBe(50);
    expect(goalProgress({ id: 'm', title: '', kind: 'milestone', done: true }, week, subjects).percent).toBe(100);
  });
});

describe('library recommendations', () => {
  const base = {
    id: 'x',
    name: 'X',
    pricePerMonth: 1500,
    distanceKm: 2,
    facilities: ['ac', 'wifi'],
    tags: ['Silent zone', 'MPPSC'],
    rating: 4.6,
    reviewCount: 120,
    availableSeats: 10,
  } as unknown as Library;
  const prefs: RecommendationPreferences = {
    maxMonthlyBudget: 2000,
    maxDistanceKm: 5,
    facilities: ['ac', 'wifi'],
    slot: 'full-day',
    needsQuiet: true,
    exam: 'MPPSC',
  };

  it('explains every point awarded and lost', () => {
    const good = scoreLibrary(base, prefs);
    expect(good.score).toBeGreaterThan(85);
    expect(good.tradeOffs).toEqual([]);
    expect(good.reasons.join(' ')).toContain('Popular with MPPSC aspirants');

    const poor = scoreLibrary({ ...base, pricePerMonth: 3000, distanceKm: 9, facilities: ['ac'], tags: [] } as Library, prefs);
    expect(poor.score).toBeLessThan(good.score);
    expect(poor.tradeOffs.join(' ')).toMatch(/over budget.*beyond your 5 km.*No high-speed wi-fi.*silent zone/i);
  });

  it('applies half-day pricing and ranks best first', () => {
    const pricey = { ...base, id: 'y', pricePerMonth: 3000 } as Library;
    expect(scoreLibrary(pricey, { ...prefs, slot: 'morning' }).tradeOffs).toEqual([]); // ₹1,800 for a half-day slot
    expect(rankLibraries([pricey, base], prefs)[0].library.id).toBe('x');
  });
});

