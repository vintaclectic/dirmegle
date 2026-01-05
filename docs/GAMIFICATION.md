# Dirmegle Gamification Documentation

## Overview

Dirmegle features a comprehensive gamification system including Karma/XP, tiers, achievements, and rewards to encourage positive interactions.

## Karma/XP System

### XP Rewards

| Action | XP Earned |
|--------|-----------|
| Match Time (per minute) | +2 |
| Positive Vote Received | +15 |
| Game Completion | +10 |
| Game Win | +25 |
| Challenge Complete | +50 |
| Host Bonus | +5 |
| Streak Bonus (per match) | +3 |
| Daily Login | +10 |
| First Match of Day | +20 |

### XP Penalties

| Action | XP Lost |
|--------|---------|
| Negative Vote Received | -10 |
| Report Received | -25 |
| Verified Report | -100 |
| Instant Skip (<30s) | -5 |
| Rage Exit | -15 |
| Toxic Behavior | -50 |

## Tier System

| Tier | XP Required | Perks |
|------|-------------|-------|
| Bronze | 0 | Basic features |
| Silver | 500 | Custom avatar frame |
| Gold | 2,000 | Priority matchmaking |
| Platinum | 5,000 | Exclusive badges |
| Diamond | 10,000 | VIP room access |
| Master | 20,000 | Custom effects |
| Legend | 50,000 | All features unlocked |

## Level System

XP requirements per level:
- Levels 1-10: 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200, 4000
- Levels 11-20: 5000, 6200, 7600, 9200, 11000, 13000, 15200, 17600, 20200, 23000
- Levels 21+: +5000 per level

## Achievements

### Connection Achievements
- **First Contact** - Complete your first match
- **Social Butterfly** - Connect with 10 different people
- **Networker** - Connect with 50 people
- **Influencer** - Connect with 100 people

### Time Achievements
- **Chatterbox** - Spend 1 hour in matches
- **Conversationalist** - Spend 10 hours in matches
- **Marathon Talker** - Spend 100 hours in matches

### Game Achievements
- **Game On** - Play your first mini-game
- **Winner** - Win 10 games
- **Champion** - Win 100 games
- **Trivia Master** - Answer 50 trivia questions correctly

### Streak Achievements
- **Hot Streak** - 3 matches in a row
- **On Fire** - 5 matches in a row
- **Unstoppable** - 10 matches in a row

## Mini-Games

### Available Games

| Game | Description | XP Reward |
|------|-------------|-----------|
| Trivia | Answer random questions | 10-25 |
| Would You Rather | Choose between options | 5-15 |
| Truth or Dare | Classic party game | 5-20 |
| 20 Questions | Guess the word | 15-30 |

## Notifications

### Notification Types

| Type | Trigger |
|------|---------|
| `karma_update` | XP gained/lost |
| `achievement_unlocked` | New achievement earned |
| `tier_promotion` | Tier upgrade |
| `game_reminder` | Upcoming game |
| `event_reminder` | Scheduled event |
| `match_ready` | Match found |
| `system_alert` | System announcements |

## Cosmetics

### Types
- **Avatar Frames** - Tier-based borders
- **Badges** - Achievement indicators
- **Effects** - Match entry animations
- **Themes** - UI color themes

### Rarity
- Common
- Rare
- Epic
- Legendary
