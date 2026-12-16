
export interface Message {
  id: string | number;
  content: string;
  senderId: string | number;
  conversationId?: string | number;
  createdAt?: string;
  type?: string;
}

export interface Conversation {
  id: string | number;
  name?: string;
  avatar?: string;
  lastMessage?: string;
  unread?: number;
  type?: string;
}
