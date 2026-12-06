import type { PostKind, Quarter, SectionId, TablePresetId } from './types';

// Wording below is taken from the IIC 8.0 reporting template.

export const ACTIVITY_CATEGORIES = [
  'Calendar Activity',
  'MIC Driven Activity',
  'Self-Driven Activity',
  'Celebration Activity',
  'R&D Cell Activity',
];

export const LED_BY = ['Institute Council', 'Student Council'];

export const THEMES = [
  'IPR & Technology Transfer',
  'Innovation & Design Thinking',
  'Entrepreneurship & Startup',
  'Pre-Incubation & Incubation Management',
  'Safe and Trusted AI',
  'Human Capital',
  'Science',
  'Resilience, Innovation & Efficiency',
  'Inclusion for Social Empowerment',
  'Democratizing AI Resources',
  'Economic Growth & Social Good',
];

export const MODES = ['Offline', 'Online', 'Hybrid'] as const;
export const LEVELS = ['1', '2', '3', '4'];

export const PLATFORMS = ['MS Teams', 'Google Meet', 'Zoom', 'YouTube Live', 'Webex'];

export const VENUES = [
  'Amriteswari Hall',
  'Anugraha Hall',
  'Sandeepani Hall',
  'Acharya Hall',
  'Viveka Hall',
  'AB-III Conference Hall',
  'AB-III Seminar Hall',
  'Academic Block 1',
  'Academic Block 2',
  'Academic Block 3',
];

export const CAMPUS_SUFFIX = 'Amrita Vishwa Vidyapeetham, Coimbatore';

export const SALUTATIONS = ['Dr.', 'Mr.', 'Ms.', 'Mrs.', 'Prof.'];

export const ROLES = [
  'Faculty Coordinator',
  'Student Coordinator',
  'Student Co-Coordinator',
  'Event Manager',
  'Social Media Coordinator',
  'Department Coordinators',
  'SPOC',
  'Convener - IIC',
  'Volunteer Team',
];

export const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year'];

export const PROGRAMMES = [
  'B.Tech CSE',
  'B.Tech CSE (AI)',
  'B.Tech CSE (Cyber Security)',
  'B.Tech AIE',
  'B.Tech AIDS',
  'B.Tech ECE',
  'B.Tech EEE',
  'B.Tech EAC',
  'B.Tech ELC',
  'B.Tech MEE',
  'B.Tech CHE',
  'B.Tech Aerospace',
  'B.Tech Civil',
  'Int. MSc Data Science',
  'Int. MSc Mathematics',
  'Int. MSc Physics',
  'Int. MSc Chemistry',
  'M.Tech',
  'MCA',
  'MBA',
  'BBA',
  'B.Com',
  'BCA',
  'Ph.D.',
];

export const IP_TYPES = ['Patent', 'Design Patent', 'Trademark', 'Copyright'];

export const SPEAKER_HEADINGS = [
  'Expert/Speaker Details',
  'Speaker Details',
  'Expert Details',
  'Resource Person Details',
];

export const KNOWN_TITLES = [
  'Session on Lean Start-up & Minimum Viable Product/Business',
  'Workshop on Prototype/Process Design and Development',
  'Workshop: Protecting IPR and IP Management for Start-ups',
  'Intra Institutional Start-up Competition and Reward Best Start-ups',
  'Mentoring Event: Demo Day/Poster Presentation of Business Plans & Mentor Linkages',
  'Smart India Hackathon - Internal Hackathon',
];

export const QUARTERS: { value: Quarter; label: string; months: number[] }[] = [
  { value: 'Q1', label: 'Q1 · Sep – Nov', months: [9, 10, 11] },
  { value: 'Q2', label: 'Q2 · Dec – Feb', months: [12, 1, 2] },
  { value: 'Q3', label: 'Q3 · Mar – May', months: [3, 4, 5] },
  { value: 'Q4', label: 'Q4 · Jun – Aug', months: [6, 7, 8] },
];

export const POST_KINDS: { value: PostKind; label: string; heading: string; defaultLabel: string }[] = [
  { value: 'pre', label: 'Pre-activity post', heading: 'Pre Activity Social Media Post screenshot', defaultLabel: 'Pre Activity Post' },
  { value: 'post', label: 'Post-activity post', heading: 'Post Activity Social Media Post screenshot', defaultLabel: 'Post Activity Post' },
  { value: 'media', label: 'Newspaper / newsletter', heading: 'Media Coverage', defaultLabel: 'Media Coverage' },
];

export interface SectionMeta {
  id: SectionId;
  /** heading printed in the report */
  heading: string;
  /** short name in the editor outline */
  short: string;
  hint: string;
}

export const SECTIONS: SectionMeta[] = [
  { id: 'session', heading: 'Session Details', short: 'Session details', hint: 'Title, date, duration, venue and the IIC portal fields.' },
  { id: 'objective', heading: 'Objective', short: 'Objective', hint: 'Why the activity was organised and what it set out to do, in 4–5 lines.' },
  { id: 'speakers', heading: 'Expert/Speaker Details', short: 'Experts / speakers', hint: 'One row per speaker. Leave this section out if there was no speaker.' },
  { id: 'description', heading: 'Activity Description', short: 'Activity description', hint: '150–200 words, written as points: how it started, topics, demos, Q&A, activities.' },
  { id: 'participants', heading: 'Participant details', short: 'Participants', hint: 'Numbers as recorded in the attendance sheet.' },
  { id: 'highlights', heading: 'Key Highlights', short: 'Key highlights', hint: '5–8 short points on what made the activity meaningful.' },
  { id: 'outcome', heading: 'Activity Outcome', short: 'Activity outcome', hint: 'What participants gained. Match the KPIs entered on the IIC portal.' },
  { id: 'kpi', heading: 'Key Performance Indicator', short: 'KPI', hint: 'The measurable results: counts, prototypes, IP filings, winners.' },
  { id: 'feedback', heading: 'Feedback / Reflection', short: 'Feedback', hint: '2–3 participants in their own words.' },
  { id: 'team', heading: 'Organizing Team Members', short: 'Organising team', hint: 'Faculty coordinator, student coordinators, event and social media leads.' },
  { id: 'photos', heading: 'Photographs/Screenshots', short: 'Photographs', hint: 'At least four photos; one of them must be geotagged.' },
  { id: 'social', heading: 'Media Coverage and Pre & Post Activity Social Media Post screenshot', short: 'Social media & media', hint: 'Posts on the official handles, tagging AICTE, MIC and MoE, with the IIC logo.' },
  { id: 'attendance', heading: 'Attendance details', short: 'Attendance', hint: 'Scanned, signed attendance sheet. It is attached at the end as an annexure.' },
];

export const sectionMeta = (id: SectionId) => SECTIONS.find((s) => s.id === id)!;

export const PHOTO_GUIDES = [
  'Banner used for the activity',
  'Common viewing – dais / screen with banner',
  'Students & staff participation',
  'Candid / unique activity moment',
];

export interface TablePreset {
  id: TablePresetId;
  name: string;
  title: string;
  numbered: boolean;
  columns: { label: string; width: number }[];
}

export const TABLE_PRESETS: TablePreset[] = [
  { id: 'teams', name: 'Prototype / project teams', title: '', numbered: false, columns: [
    { label: 'Yukti ID', width: 2 }, { label: 'Team Name', width: 1.6 }, { label: 'Project Title', width: 3 }, { label: 'Team Details', width: 4 },
  ] },
  { id: 'ip', name: 'IP filings', title: '', numbered: true, columns: [
    { label: 'Title', width: 7 }, { label: 'Type of IP', width: 1.6 },
  ] },
  { id: 'winners', name: 'Track-wise winners', title: 'Track Wise Winners', numbered: true, columns: [
    { label: 'Track', width: 5 }, { label: 'Winners', width: 4 },
  ] },
  { id: 'judges', name: 'Judges', title: 'Judges', numbered: true, columns: [
    { label: 'Academic Judges', width: 4 }, { label: 'Industry Judges', width: 4 },
  ] },
  { id: 'jury', name: 'Jury panels', title: 'Jury Panels', numbered: false, columns: [
    { label: 'Panel Number', width: 1.5 }, { label: 'Jury Members', width: 7 },
  ] },
  { id: 'shortlist', name: 'Shortlisted teams', title: 'Shortlisted Teams', numbered: true, columns: [
    { label: 'Team Name', width: 4 }, { label: 'YUKTI ID', width: 3 },
  ] },
  { id: 'split', name: 'Participation split-up', title: 'Participation split-up', numbered: false, columns: [
    { label: 'Category', width: 3 }, { label: 'Count', width: 2 }, { label: 'No. of Teams', width: 2 },
  ] },
  { id: 'custom', name: 'Custom table', title: '', numbered: false, columns: [
    { label: 'Column 1', width: 1 }, { label: 'Column 2', width: 1 },
  ] },
];
