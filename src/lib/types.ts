export type Point = [number, number];

export interface Attachment {
  fileId: string;
  name: string;
  mime: string;
}

export interface Room {
  id: string;
  name: string;
  color: string;
  polygon: Point[] | null;
}

export interface Task {
  id: string;
  title: string;
  roomId: string | null;
  file: Attachment | null;
  done: boolean;
  createdBy: string | null;
  createdAt: string;
  /** Tasks with the same group id move together and must be completed in order. */
  groupId: string | null;
}

export interface ShoppingItem {
  id: string;
  name: string;
  quantity: string;
  roomId: string | null;
  store: string;
  price: number | null;
  url: string;
  note: string;
  file: Attachment | null;
  bought: boolean;
  createdBy: string | null;
}

export interface TopicSummary {
  id: string;
  title: string;
  category: string;
  roomId: string | null;
  decided: boolean;
  proposals: number;
  comments: number;
  createdBy: string | null;
}

export interface Proposal {
  id: string;
  title: string;
  note: string;
  url: string;
  price: number | null;
  file: Attachment | null;
  createdBy: string | null;
  votes: number;
  votedByMe: boolean;
  chosen: boolean;
}

export interface TopicComment {
  id: string;
  body: string;
  file: Attachment | null;
  createdBy: string | null;
  createdByColor: string | null;
  createdAt: string;
}

export interface TopicDetail extends TopicSummary {
  proposalList: Proposal[];
  commentList: TopicComment[];
}

export interface DoorOpening {
  start: Point;
  end: Point;
}

/** One measured wall: two points on the plan (percent) and the real distance between them. */
export interface ScaleLine {
  a: Point;
  b: Point;
  meters: number;
}

export interface WallPaint {
  hex: string;
  label: string;
}

/** Position is in plan percent, so furniture follows the rooms; rot is radians in the model. */
export interface FurnitureItem {
  id: string;
  type: string;
  x: number;
  y: number;
  rot: number;
}

export interface Design {
  scale: ScaleLine | null;
  ceiling: number;
  walls: Record<string, WallPaint>;
  furniture: FurnitureItem[];
}

export interface Floorplan {
  fileId: string;
  width: number;
  height: number;
  doors?: DoorOpening[];
  design?: Design;
}

/** Admin overview: counts only. No member names, content or per-person activity. */
export interface AdminStats {
  homes: number;
  members: number;
  tasks: number;
  tasksDone: number;
  shoppingItems: number;
  topics: number;
  files: number;
  fileBytes: number;
  aiScans: number;
  devicesWithPush: number;
}

export interface AdminHome {
  id: string;
  name: string;
  createdAt: string;
  members: number;
  fileBytes: number;
  aiScans: number;
  /** null means unlimited */
  aiLimit: number | null;
}

export interface AiCodeInfo {
  id: string;
  label: string;
  maxHomes: number;
  /** null means unlimited readings for a home that uses the code */
  scans: number | null;
  uses: number;
  revoked: boolean;
  createdAt: string;
}

export interface MemberInfo {
  id: string;
  name: string;
  color: string;
}
