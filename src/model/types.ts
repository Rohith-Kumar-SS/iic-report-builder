// The report as the person fills it in. Everything the exporters need comes from here.

export type SectionId =
  | 'session'
  | 'objective'
  | 'speakers'
  | 'description'
  | 'participants'
  | 'highlights'
  | 'outcome'
  | 'kpi'
  | 'feedback'
  | 'team'
  | 'photos'
  | 'social'
  | 'attendance';

export type Quarter = 'Q1' | 'Q2' | 'Q3' | 'Q4';
export type PresetId = 'blank' | 'talk' | 'workshop' | 'hackathon' | 'expo' | 'ipr';

/** One bullet point. level 1 = numbered sub-point under the previous bullet. */
export interface Point {
  id: string;
  text: string;
  level: 0 | 1;
}

export interface Speaker {
  id: string;
  salutation: string;
  name: string;
  designation: string;
  organization: string;
  about: string;
}

export interface Feedback {
  id: string;
  name: string;
  year: string;
  programme: string;
  text: string;
}

export interface TeamMember {
  id: string;
  role: string;
  salutation: string;
  name: string;
  detail: string;
}

export interface Photo {
  id: string;
  imageId: string | null;
  caption: string;
  geotagged: boolean;
  gpsFound?: boolean;
}

export type PostKind = 'pre' | 'post' | 'media';

export interface SocialPost {
  id: string;
  kind: PostKind;
  imageId: string | null;
  link: string;
  label: string;
}

export interface Attachment {
  id: string;
  fileId: string;
  name: string;
  type: 'pdf' | 'image';
  pages?: number;
}

export interface TableColumn {
  id: string;
  label: string;
  /** relative width weight */
  width: number;
}

export interface TableRow {
  id: string;
  cells: string[];
}

export type TablePresetId =
  | 'custom'
  | 'teams'
  | 'ip'
  | 'winners'
  | 'judges'
  | 'jury'
  | 'shortlist'
  | 'split';

export interface TableData {
  id: string;
  title: string;
  preset: TablePresetId;
  numbered: boolean;
  columns: TableColumn[];
  rows: TableRow[];
}

export interface ExtraSection {
  id: string;
  title: string;
  after: SectionId;
  kind: 'table' | 'points' | 'text';
  text: string;
  points: Point[];
  table: TableData;
}

export interface Session {
  dateMode: 'single' | 'multiple' | 'range';
  /** ISO dates, yyyy-mm-dd */
  dates: string[];
  durationMode: 'time' | 'days' | 'hours' | 'custom';
  startTime: string;
  endTime: string;
  days: string;
  hours: string;
  durationText: string;
  level: string;
  mode: '' | 'Offline' | 'Online' | 'Hybrid';
  venue: string;
  addCampus: boolean;
  platform: string;
  meetingLink: string;
  category: string;
  ledBy: string;
  theme: string;
}

export interface Report {
  id: string;
  version: 1;
  createdAt: number;
  updatedAt: number;
  preset: PresetId;
  title: string;
  quarter: Quarter | '';
  /** '' means use the automatic name */
  fileName: string;
  session: Session;
  objective: string;
  speakers: { include: boolean; heading: string; numbered: boolean; list: Speaker[] };
  description: { intro: string; points: Point[] };
  participants: { students: string; staff: string; external: string; note: string };
  highlights: Point[];
  outcome: { intro: string; points: Point[] };
  kpi: { include: boolean; headline: string; points: Point[]; tables: TableData[]; note: string };
  feedback: { heading: string; list: Feedback[] };
  team: TeamMember[];
  photos: { heading: string; showCaptions: boolean; crop: boolean; list: Photo[] };
  social: { heading: string; list: SocialPost[] };
  attendance: { list: Attachment[] };
  extras: ExtraSection[];
  newPage: Partial<Record<SectionId, boolean>>;
}

export interface Settings {
  spelling: 'en-GB' | 'en-US';
  pageSize: 'LETTER' | 'A4';
  justify: boolean;
  languageTool: boolean;
  dictionary: string[];
}

export const DEFAULT_SETTINGS: Settings = {
  spelling: 'en-GB',
  pageSize: 'LETTER',
  justify: true,
  languageTool: true,
  dictionary: [],
};
