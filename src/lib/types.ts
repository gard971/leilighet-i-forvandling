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

export interface Floorplan {
  fileId: string;
  width: number;
  height: number;
  doors?: DoorOpening[];
}

export interface MemberInfo {
  id: string;
  name: string;
  color: string;
}
