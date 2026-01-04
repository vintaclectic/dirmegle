import type { GameType, GameState, GameAction, GameResult } from '../types/games.js';
import { GAME_DEFINITIONS, TRUTH_PROMPTS, DARE_PROMPTS, WOULD_YOU_RATHER_OPTIONS, WHO_MOST_LIKELY_PROMPTS } from '../constants/games.js';
import { pickRandom, shuffleArray } from '../utils/validation.js';

export interface GameContext {
  gameType: GameType;
  participants: string[];
  state: GameState;
  round: number;
  maxRounds: number;
  startedAt: Date;
  scores: Record<string, number>;
}

export function initializeGame(gameType: GameType, participants: string[]): GameContext {
  const definition = GAME_DEFINITIONS[gameType];
  const initialState = getInitialState(gameType, participants);

  return {
    gameType,
    participants,
    state: initialState,
    round: 1,
    maxRounds: definition.maxRounds,
    startedAt: new Date(),
    scores: participants.reduce((acc, p) => ({ ...acc, [p]: 0 }), {}),
  };
}

function getInitialState(gameType: GameType, participants: string[]): GameState {
  switch (gameType) {
    case 'truth_or_dare':
      return {
        currentPlayerId: participants[0],
        completed: false,
        skipped: false,
      };

    case 'would_you_rather': {
      const options = pickRandom(WOULD_YOU_RATHER_OPTIONS);
      return {
        optionA: options.a,
        optionB: options.b,
        votes: {},
        revealed: false,
      };
    }

    case 'who_most_likely':
      return {
        prompt: pickRandom(WHO_MOST_LIKELY_PROMPTS),
        votes: {},
        revealed: false,
      };

    case 'trivia':
      return {
        question: 'What is the capital of France?',
        options: ['London', 'Paris', 'Berlin', 'Madrid'],
        correctIndex: 1,
        answers: {},
        revealed: false,
        scores: {},
      };

    case 'speed_questions':
      return {
        questions: shuffleArray([
          'Favorite movie?',
          'Dream vacation?',
          'Superpower you want?',
          'Last song you listened to?',
          'Favorite food?',
        ]),
        currentIndex: 0,
        answers: {},
        timeRemaining: 60,
      };

    case 'emoji_only':
      return {
        duration: 120,
        startedAt: new Date(),
        violations: {},
      };

    default:
      return {} as GameState;
  }
}

export function processGameAction(context: GameContext, action: GameAction): GameContext {
  const { gameType, state, participants, round, maxRounds, scores } = context;

  switch (gameType) {
    case 'truth_or_dare':
      return processTruthOrDare(context, action);

    case 'would_you_rather':
      return processWouldYouRather(context, action);

    case 'who_most_likely':
      return processWhoMostLikely(context, action);

    case 'trivia':
      return processTrivia(context, action);

    default:
      return context;
  }
}

function processTruthOrDare(context: GameContext, action: GameAction): GameContext {
  const state = context.state as { currentPlayerId: string; choice?: string; prompt?: string; completed: boolean; skipped: boolean };

  if (action.type === 'choose') {
    const choice = action.payload.choice as 'truth' | 'dare';
    const prompts = choice === 'truth' ? TRUTH_PROMPTS : DARE_PROMPTS;
    return {
      ...context,
      state: {
        ...state,
        choice,
        prompt: pickRandom(prompts),
      },
    };
  }

  if (action.type === 'complete') {
    const newScores = { ...context.scores };
    newScores[state.currentPlayerId] = (newScores[state.currentPlayerId] || 0) + 10;

    // Move to next player
    const currentIndex = context.participants.indexOf(state.currentPlayerId);
    const nextIndex = (currentIndex + 1) % context.participants.length;
    const isNewRound = nextIndex === 0;

    return {
      ...context,
      round: isNewRound ? context.round + 1 : context.round,
      scores: newScores,
      state: {
        currentPlayerId: context.participants[nextIndex],
        completed: false,
        skipped: false,
      },
    };
  }

  if (action.type === 'skip') {
    const currentIndex = context.participants.indexOf(state.currentPlayerId);
    const nextIndex = (currentIndex + 1) % context.participants.length;
    const isNewRound = nextIndex === 0;

    return {
      ...context,
      round: isNewRound ? context.round + 1 : context.round,
      state: {
        currentPlayerId: context.participants[nextIndex],
        completed: false,
        skipped: false,
      },
    };
  }

  return context;
}

function processWouldYouRather(context: GameContext, action: GameAction): GameContext {
  const state = context.state as { optionA: string; optionB: string; votes: Record<string, 'a' | 'b'>; revealed: boolean };

  if (action.type === 'vote') {
    const newVotes = { ...state.votes, [action.odificuserId]: action.payload.choice as 'a' | 'b' };
    const allVoted = context.participants.every(p => newVotes[p]);

    return {
      ...context,
      state: {
        ...state,
        votes: newVotes,
        revealed: allVoted,
      },
    };
  }

  if (action.type === 'next_round') {
    const options = pickRandom(WOULD_YOU_RATHER_OPTIONS);
    return {
      ...context,
      round: context.round + 1,
      state: {
        optionA: options.a,
        optionB: options.b,
        votes: {},
        revealed: false,
      },
    };
  }

  return context;
}

function processWhoMostLikely(context: GameContext, action: GameAction): GameContext {
  const state = context.state as { prompt: string; votes: Record<string, string>; revealed: boolean };

  if (action.type === 'vote') {
    const newVotes = { ...state.votes, [action.odificuserId]: action.payload.votedFor as string };
    const allVoted = context.participants.every(p => newVotes[p]);

    if (allVoted) {
      // Count votes and award points
      const voteCounts: Record<string, number> = {};
      Object.values(newVotes).forEach(v => {
        voteCounts[v] = (voteCounts[v] || 0) + 1;
      });

      const maxVotes = Math.max(...Object.values(voteCounts));
      const winners = Object.entries(voteCounts).filter(([_, c]) => c === maxVotes).map(([id]) => id);

      const newScores = { ...context.scores };
      winners.forEach(w => {
        newScores[w] = (newScores[w] || 0) + 10;
      });

      return {
        ...context,
        scores: newScores,
        state: {
          ...state,
          votes: newVotes,
          revealed: true,
        },
      };
    }

    return {
      ...context,
      state: { ...state, votes: newVotes },
    };
  }

  if (action.type === 'next_round') {
    return {
      ...context,
      round: context.round + 1,
      state: {
        prompt: pickRandom(WHO_MOST_LIKELY_PROMPTS),
        votes: {},
        revealed: false,
      },
    };
  }

  return context;
}

function processTrivia(context: GameContext, action: GameAction): GameContext {
  const state = context.state as { question: string; options: string[]; correctIndex: number; answers: Record<string, number>; revealed: boolean; scores: Record<string, number> };

  if (action.type === 'answer') {
    const newAnswers = { ...state.answers, [action.odificuserId]: action.payload.answerIndex as number };
    const allAnswered = context.participants.every(p => newAnswers[p] !== undefined);

    if (allAnswered) {
      const newScores = { ...context.scores };
      Object.entries(newAnswers).forEach(([userId, answer]) => {
        if (answer === state.correctIndex) {
          newScores[userId] = (newScores[userId] || 0) + 15;
        }
      });

      return {
        ...context,
        scores: newScores,
        state: { ...state, answers: newAnswers, revealed: true },
      };
    }

    return {
      ...context,
      state: { ...state, answers: newAnswers },
    };
  }

  return context;
}

export function isGameComplete(context: GameContext): boolean {
  return context.round > context.maxRounds;
}

export function getGameResult(context: GameContext): GameResult {
  const { gameType, scores, participants, startedAt } = context;
  const duration = Date.now() - startedAt.getTime();

  const sortedScores = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const winnerId = sortedScores[0]?.[0];

  const definition = GAME_DEFINITIONS[gameType];
  const xpAwarded: Record<string, number> = {};

  participants.forEach((p, i) => {
    let xp = definition.xpReward;
    if (p === winnerId) xp *= 1.5;
    if (i === 1) xp *= 0.8;
    xpAwarded[p] = Math.round(xp);
  });

  return {
    gameType,
    winnerId,
    scores,
    xpAwarded,
    duration,
  };
}
