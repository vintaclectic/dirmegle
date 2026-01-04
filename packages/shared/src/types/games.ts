export type GameType =
  | 'truth_or_dare'
  | 'would_you_rather'
  | 'who_most_likely'
  | 'emoji_only'
  | 'speed_questions'
  | 'trivia'
  | 'roast_mode'
  | 'storytelling'
  | 'improv'
  | 'meme_reaction';

export interface GameDefinition {
  type: GameType;
  name: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  isTeamBased: boolean;
  roundDuration: number;
  maxRounds: number;
  xpReward: number;
  requiredTier?: string;
  isOptIn: boolean;
}

export interface TruthOrDareState {
  currentPlayerId: string;
  choice?: 'truth' | 'dare';
  prompt?: string;
  completed: boolean;
  skipped: boolean;
}

export interface WouldYouRatherState {
  optionA: string;
  optionB: string;
  votes: Record<string, 'a' | 'b'>;
  revealed: boolean;
}

export interface WhoMostLikelyState {
  prompt: string;
  votes: Record<string, string>; // odificuserId -> votedForUserId
  revealed: boolean;
}

export interface TriviaState {
  question: string;
  options: string[];
  correctIndex: number;
  answers: Record<string, number>; // odificuserId -> answerIndex
  revealed: boolean;
  scores: Record<string, number>;
}

export interface SpeedQuestionsState {
  questions: string[];
  currentIndex: number;
  answers: Record<string, string[]>;
  timeRemaining: number;
}

export interface EmojiOnlyState {
  duration: number;
  startedAt: Date;
  violations: Record<string, number>;
}

export type GameState =
  | TruthOrDareState
  | WouldYouRatherState
  | WhoMostLikelyState
  | TriviaState
  | SpeedQuestionsState
  | EmojiOnlyState;

export interface GameAction {
  type: string;
  payload: Record<string, unknown>;
  odificuserId: string;
  timestamp: Date;
}

export interface GameResult {
  gameType: GameType;
  winnerId?: string;
  winningTeamId?: string;
  scores: Record<string, number>;
  xpAwarded: Record<string, number>;
  duration: number;
}
