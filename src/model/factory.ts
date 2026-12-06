import { TABLE_PRESETS } from './options';
import type {
  Attachment, ExtraSection, Feedback, Photo, Point, PostKind, PresetId, Report, SocialPost, Speaker,
  TableData, TablePresetId, TeamMember,
} from './types';

export const uid = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`).slice(0, 18);

export const newPoint = (text = '', level: 0 | 1 = 0): Point => ({ id: uid(), text, level });
export const points = (...texts: string[]): Point[] => texts.map((t) => newPoint(t));
export const newSpeaker = (p: Partial<Speaker> = {}): Speaker => ({
  id: uid(), salutation: '', name: '', designation: '', organization: '', about: '', ...p,
});
export const newFeedback = (p: Partial<Feedback> = {}): Feedback => ({
  id: uid(), name: '', year: '', programme: '', text: '', ...p,
});
export const newMember = (p: Partial<TeamMember> = {}): TeamMember => ({
  id: uid(), role: '', salutation: '', name: '', detail: '', ...p,
});
export const newPhoto = (caption = ''): Photo => ({ id: uid(), imageId: null, caption, geotagged: false });
export const newPost = (kind: PostKind, label: string): SocialPost => ({ id: uid(), kind, imageId: null, link: '', label });
export const newAttachment = (p: Omit<Attachment, 'id'>): Attachment => ({ id: uid(), ...p });

export function newTable(preset: TablePresetId = 'custom', rows = 2): TableData {
  const p = TABLE_PRESETS.find((t) => t.id === preset) ?? TABLE_PRESETS[TABLE_PRESETS.length - 1];
  return {
    id: uid(),
    title: p.title,
    preset: p.id,
    numbered: p.numbered,
    columns: p.columns.map((c) => ({ id: uid(), label: c.label, width: c.width })),
    rows: Array.from({ length: rows }, () => ({ id: uid(), cells: p.columns.map(() => '') })),
  };
}

export function newExtra(p: Partial<ExtraSection> = {}): ExtraSection {
  return {
    id: uid(), title: '', after: 'speakers', kind: 'table', text: '', points: [newPoint()], table: newTable('custom'), ...p,
  };
}

export function blankReport(preset: PresetId = 'blank'): Report {
  const now = Date.now();
  return {
    id: uid(),
    version: 1,
    createdAt: now,
    updatedAt: now,
    preset,
    title: '',
    quarter: '',
    fileName: '',
    session: {
      dateMode: 'single', dates: [''], durationMode: 'time', startTime: '', endTime: '', days: '', hours: '',
      durationText: '', level: '', mode: 'Offline', venue: '', addCampus: true, platform: '', meetingLink: '',
      category: 'Calendar Activity', ledBy: '', theme: '',
    },
    objective: '',
    speakers: { include: true, heading: 'Expert/Speaker Details', numbered: false, list: [newSpeaker()] },
    description: { intro: '', points: [newPoint()] },
    participants: { students: '', staff: '', external: '', note: '' },
    highlights: [newPoint()],
    outcome: { intro: '', points: [newPoint()] },
    kpi: { include: true, headline: '', points: [newPoint()], tables: [], note: '' },
    feedback: { heading: 'Feedback / Reflection', list: [newFeedback(), newFeedback()] },
    team: [
      newMember({ role: 'Faculty Coordinator' }),
      newMember({ role: 'Student Coordinator' }),
      newMember({ role: 'Event Manager' }),
      newMember({ role: 'Social Media Coordinator' }),
    ],
    photos: { heading: 'Photographs/Screenshots', showCaptions: false, crop: true, list: [newPhoto(), newPhoto(), newPhoto(), newPhoto()] },
    social: {
      heading: 'Media Coverage and Pre & Post Activity Social Media Post screenshot',
      list: [newPost('pre', 'Pre Activity Post'), newPost('post', 'Post Activity Post')],
    },
    attendance: { list: [] },
    extras: [],
    newPage: { photos: true, social: true, attendance: true },
  };
}

export interface PresetInfo {
  id: PresetId;
  name: string;
  blurb: string;
  sections: string;
}

export const PRESETS: PresetInfo[] = [
  { id: 'talk', name: 'Expert talk / session', blurb: 'One or two speakers, a hall, Q&A.', sections: 'Speaker table · KPI points' },
  { id: 'workshop', name: 'Workshop', blurb: 'Hands-on work in teams with an outcome to show.', sections: 'Project teams table' },
  { id: 'hackathon', name: 'Hackathon / competition', blurb: 'Tracks, judges, winners and awards.', sections: 'Judges · track winners' },
  { id: 'expo', name: 'Expo / demo day', blurb: 'Projects on display, mentors assigned.', sections: 'Mentor lists in KPI' },
  { id: 'ipr', name: 'IPR / patent session', blurb: 'Awareness session with ideas lined up for filing.', sections: 'IP filings table' },
  { id: 'blank', name: 'Blank template', blurb: 'Every section of the IIC 8.0 template, nothing else.', sections: 'Template as issued' },
];

export function reportFromPreset(preset: PresetId): Report {
  const r = blankReport(preset);
  switch (preset) {
    case 'talk':
      r.kpi.points = points('Number of participants trained on <topic> – ', 'Number of ideas taken forward after the session – ');
      break;
    case 'workshop':
      r.speakers.heading = 'Speaker Details';
      r.kpi.headline = '<number> Functional Prototypes developed and demonstrated';
      r.kpi.points = [];
      r.kpi.tables = [newTable('teams', 3)];
      break;
    case 'hackathon':
      r.speakers.numbered = true;
      r.speakers.list = [newSpeaker(), newSpeaker()];
      r.extras = [newExtra({ title: 'Judges', after: 'speakers', kind: 'table', table: newTable('judges', 4) })];
      r.kpi.points = points(
        'Number of Startup Ideas/Teams Registered – ',
        'Number of Ideas Evaluated by Internal and External Experts – ',
        'Number of Best Startups identified and awarded – ',
      );
      r.kpi.tables = [newTable('winners', 3)];
      r.team = [
        newMember({ role: 'Faculty Coordinator' }),
        newMember({ role: 'Student Coordinator' }),
        newMember({ role: 'Student Coordinator' }),
        newMember({ role: 'Event Manager' }),
      ];
      break;
    case 'expo':
      r.speakers.heading = 'Expert Details';
      r.kpi.points = [
        newPoint('**<number> ideas were showcased and about <number> business ideas were presented**'),
        newPoint('**<number> Mentors were assigned for further mentoring,**'),
        newPoint('', 1),
        newPoint('**<number> Innovation Ambassadors mentored the event,**'),
        newPoint('', 1),
      ];
      break;
    case 'ipr':
      r.session.theme = 'IPR & Technology Transfer';
      r.speakers.heading = 'Expert Details';
      r.kpi.points = [];
      r.kpi.tables = [newTable('ip', 3)];
      break;
  }
  return r;
}

/** A filled-in example built from the Lean Start-up session report, without photos. */
export function sampleReport(): Report {
  const r = reportFromPreset('talk');
  r.title = 'Session on “Lean Start-up & Minimum Viable Product/Business”';
  r.quarter = 'Q4';
  Object.assign(r.session, {
    dateMode: 'single', dates: ['2026-08-13'], durationMode: 'hours', hours: '4', level: '1', mode: 'Offline',
    venue: 'Amriteswari Hall', addCampus: true, category: 'Calendar Activity', ledBy: 'Institute Council',
    theme: 'Entrepreneurship & Startup',
  });
  r.objective =
    'To introduce students and faculty innovators to the Lean Start-up methodology through an interaction with Mr. Shailesh Rao, Founder and General Partner of Arc180 Ventures and former Managing Director of Google India. The session explained how startups can be built with minimal resources and iterative learning, introduced the concept of a Minimum Viable Product (MVP), and showed participants how to validate ideas quickly with real users.';
  r.speakers.heading = 'Speaker Details';
  r.speakers.list = [
    newSpeaker({
      salutation: 'Mr.', name: 'Shailesh Rao',
      designation: 'Founder and General Partner, Arc180 Ventures; Former Managing Director, Google India',
      organization: 'Arc180 Ventures (formerly Google India)',
      about:
        'He served as Managing Director of Google India, where he received the Google Founders Award for launching Google Maps and Google Earth. He later served as Vice President of International Operations at Twitter and as a Partner at TPG Global, and has mentored more than 40 startups.',
    }),
  ];
  r.description.points = points(
    'The session began with an introduction to Mr. Shailesh Rao and an overview of his experience in technology, innovation and the startup ecosystem.',
    'The speaker introduced the Lean Start-up methodology and explained why it matters for early-stage ventures that have to work with limited time, money and resources.',
    'He explained the Build–Measure–Learn feedback loop and showed how startups can test their assumptions, learn from the results and then decide whether to continue or change direction.',
    'Participants learned quick ways to validate ideas, including customer interviews, surveys, prototypes and pilot tests.',
    'In a hands-on activity, students and faculty innovators identified a problem, defined their target users and outlined an MVP and validation plan for their own ideas.',
    'Mentors from the IIC team moved between the groups during the activity, reviewed each MVP outline and suggested simpler ways to test the riskiest assumption first.',
    'The session ended with an open Q&A and an overview of the mentorship support available to take MVPs forward.',
  );
  r.participants = { students: '350', staff: '30', external: '1', note: '' };
  r.highlights = points(
    'Direct interaction with Mr. Shailesh Rao, an experienced technology leader, investor and startup mentor.',
    'A clear introduction to the Lean Start-up methodology and the Build–Measure–Learn loop.',
    'A practical explanation of the MVP concept and how to test early versions of a solution with real users.',
    'Practical tools such as the Lean Canvas, and real startup examples of iteration and pivoting.',
    'A hands-on MVP planning activity for students and faculty innovators.',
  );
  r.outcome.points = points(
    'Participants understood the Lean Start-up methodology and how it helps build startups with minimal resources through iterative learning.',
    'Students and faculty innovators learned what an MVP is and how to build and test one with real users.',
    'Participants began outlining MVP and validation plans for their own ideas.',
  );
  r.kpi.points = points(
    'Number of participants trained on Lean Start-up and MVP development – **350+**',
    'Number of ideas progressing towards MVP development or testing – **120**',
    'Number of teams receiving mentorship to refine their startup ideas – **12**',
  );
  r.feedback.list = [
    newFeedback({ name: 'Ananya R', year: '3rd Year', programme: 'B.Tech CSE', text: 'The session gave me a better understanding of how technology can be used to build real-world solutions. The speaker’s experiences were very inspiring.' }),
    newFeedback({ name: 'Karthik S', year: '3rd Year', programme: 'B.Tech ECE', text: 'The interactive discussion and Q&A helped me understand entrepreneurship and startup opportunities better. It motivated me to develop my own ideas.' }),
  ];
  r.team = [
    newMember({ role: 'Faculty Coordinator', salutation: 'Dr.', name: 'Meera K' }),
    newMember({ role: 'Department Coordinators', name: 'Respective Batch Coordinators' }),
  ];
  return r;
}
