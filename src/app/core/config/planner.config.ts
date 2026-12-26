/** Starter subjects offered when a student creates a plan, keyed by target exam. */
export const STARTER_SUBJECTS: Readonly<Record<string, readonly string[]>> = {
  MPPSC: ['History & Culture', 'Geography', 'Polity & Governance', 'Economy', 'Madhya Pradesh GK', 'CSAT (Aptitude)'],
  'UPSC CSE': ['History', 'Geography', 'Polity', 'Economy', 'Environment', 'Current Affairs'],
  'SSC CGL': ['Quantitative Aptitude', 'Reasoning', 'English', 'General Awareness'],
  'Banking (IBPS / SBI)': ['Quantitative Aptitude', 'Reasoning', 'English', 'General & Banking Awareness'],
  JEE: ['Physics', 'Chemistry', 'Mathematics'],
  NEET: ['Physics', 'Chemistry', 'Biology'],
  CA: ['Accounting', 'Law', 'Economics', 'Quantitative Aptitude'],
  GATE: ['Core Subject', 'Engineering Mathematics', 'General Aptitude'],
  CAT: ['Quantitative Ability', 'Verbal Ability & RC', 'Data Interpretation & LR'],
};

export const DEFAULT_STARTER_SUBJECTS: readonly string[] = ['Subject 1', 'Subject 2', 'Revision'];
