import type { GameDefinition } from "../schemas/game.js";

export interface SampleGameEntry {
  id: string;
  definition: GameDefinition;
}

export const SAMPLE_GAME_ENTRIES: SampleGameEntry[] = [
  {
    "id": "sample-sticker-shark-sneakers",
    "definition": {
      "mode": "platformer",
      "subgenre": "classic",
      "title": "Супер-Акула в кроссовках",
      "summary": "Акула в синих кроссовках мчится по облакам и под водой, обходит пушки и побеждает Мега-Краба.",
      "introLine": "Акула шнурует кроссовки и выпрыгивает на небесный мост!",
      "victoryLine": "Ура! Акула дошла до портала и собрала все золотые звёзды!",
      "genre": "Стикер-платформер",
      "themeId": "space",
      "accentColor": "#FF5A36",
      "coverArt": "tower",
      "controlsHint": "Стик — бег и удар вниз, A — двойной прыжок и от стен, B — действие",
      "difficulty": "normal",
      "palette": {
        "sky": "#7DD3FC",
        "ground": "#22C55E",
        "platform": "#F59E0B",
        "accent": "#FF5A36",
        "hazard": "#EF4444"
      },
      "hero": {
        "name": "Акула в кроссовках",
        "sprite": "shark",
        "color": "#38BDF8",
        "speed": 80,
        "jumpForce": 160,
        "gravity": 320,
        "maxJumps": 2,
        "dashEnabled": false,
        "action": "dash",
        "hat": "none",
        "accessory": "none"
      },
      "stickerPlatformer": {
        "version": 2,
        "heroName": "Акула в кроссовках",
        "ability": "double_jump",
        "speed": 265,
        "jumpPower": 562,
        "gravity": 1280,
        "levelSeed": 4100,
        "twist": "speed_chase",
        "ambient": "ocean",
        "lives": 3,
        "victoryLine": "Супер-Акула покорила небо и победила Мега-Краба!",
        "sprites": {
          "heroSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"59\" rx=\"16\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><path d=\"M26 16 L32 6 L37 16 Z\" fill=\"#38BDF8\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M12 34 L5 24 L15 28 L8 40 Z\" fill=\"#0284C7\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><ellipse cx=\"34\" cy=\"30\" rx=\"19\" ry=\"14\" fill=\"#38BDF8\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><path d=\"M18 33 Q34 44 51 33 Q47 42 34 43.5 Q21 42 18 33 Z\" fill=\"#F8FAFC\"/><path d=\"M37 33.5 L40.5 36.5 L44 33 L47.5 36.5 L51 33\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"41.5\" cy=\"24\" r=\"4.5\" fill=\"#FFFFFF\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><circle cx=\"42.5\" cy=\"24\" r=\"2.4\" fill=\"#1F2329\"/><circle cx=\"43.3\" cy=\"23\" r=\"0.9\" fill=\"#FFFFFF\"/><rect x=\"21\" y=\"43\" width=\"12\" height=\"10\" rx=\"4\" fill=\"#2563EB\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><rect x=\"20\" y=\"50\" width=\"14\" height=\"4\" rx=\"2\" fill=\"#FFFFFF\" stroke=\"#1F2329\" stroke-width=\"2\"/><rect x=\"35\" y=\"43\" width=\"12\" height=\"10\" rx=\"4\" fill=\"#2563EB\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><rect x=\"34\" y=\"50\" width=\"14\" height=\"4\" rx=\"2\" fill=\"#FFFFFF\" stroke=\"#1F2329\" stroke-width=\"2\"/></svg>",
          "enemySvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"56\" rx=\"15\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><path d=\"M16 24 Q9 13 20 13 Q23 20 20 25 Z\" fill=\"#F43F5E\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><path d=\"M48 24 Q55 13 44 13 Q41 20 44 25 Z\" fill=\"#F43F5E\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><rect x=\"15\" y=\"21\" width=\"34\" height=\"24\" rx=\"12\" fill=\"#FB7185\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><rect x=\"20\" y=\"28\" width=\"24\" height=\"10\" rx=\"5\" fill=\"#1E293B\" stroke=\"#1F2329\" stroke-width=\"1.8\"/><circle cx=\"26.5\" cy=\"33\" r=\"2.6\" fill=\"#FACC15\"/><circle cx=\"37.5\" cy=\"33\" r=\"2.6\" fill=\"#FACC15\"/><circle cx=\"27.3\" cy=\"32.2\" r=\"0.9\" fill=\"#FFFFFF\"/><circle cx=\"38.3\" cy=\"32.2\" r=\"0.9\" fill=\"#FFFFFF\"/><path d=\"M20 45 L16 53 M28 45 L27 53 M36 45 L37 53 M44 45 L48 53\" stroke=\"#1F2329\" stroke-width=\"2.6\" stroke-linecap=\"round\"/></svg>",
          "itemSvg": "<svg viewBox=\"0 0 64 64\"><circle cx=\"32\" cy=\"32\" r=\"20\" fill=\"#FACC15\" stroke=\"#1F2329\" stroke-width=\"2.6\"/><circle cx=\"32\" cy=\"32\" r=\"13.5\" fill=\"#FEF08A\" stroke=\"#CA8A04\" stroke-width=\"2\"/><path d=\"M32 20 L35.2 27.6 L43.5 28 L37 33.2 L39.2 41 L32 36.4 L24.8 41 L27 33.2 L20.5 28 L28.8 27.6 Z\" fill=\"#F97316\" stroke=\"#1F2329\" stroke-width=\"1.5\" stroke-linejoin=\"round\"/></svg>",
          "goalSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"34\" rx=\"18\" ry=\"24\" fill=\"#A855F7\" stroke=\"#1F2329\" stroke-width=\"2.6\"/><ellipse cx=\"32\" cy=\"34\" rx=\"11\" ry=\"17\" fill=\"#38BDF8\" stroke=\"#FFFFFF\" stroke-width=\"2.4\"/><circle cx=\"32\" cy=\"34\" r=\"5\" fill=\"#FEF08A\"/></svg>",
          "bossSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"58\" rx=\"15\" ry=\"3.5\" fill=\"#111827\" opacity=\"0.18\"/><rect x=\"21\" y=\"40\" width=\"22\" height=\"12\" rx=\"3\" fill=\"#94A3B8\" stroke=\"#111827\" stroke-width=\"2.2\"/><rect x=\"17\" y=\"15\" width=\"30\" height=\"23\" rx=\"6\" fill=\"#94A3B8\" stroke=\"#111827\" stroke-width=\"2.8\"/><rect x=\"21\" y=\"38\" width=\"22\" height=\"14\" rx=\"5\" fill=\"#FEF3C7\" stroke=\"#111827\" stroke-width=\"2.6\"/><circle cx=\"32\" cy=\"45\" r=\"3\" fill=\"#22D3EE\" stroke=\"#111827\" stroke-width=\"1.6\"/><rect x=\"20\" y=\"22\" width=\"24\" height=\"9\" rx=\"4.5\" fill=\"#0F172A\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"27\" cy=\"26.5\" r=\"2\" fill=\"#DC2626\"/><circle cx=\"37\" cy=\"26.5\" r=\"2\" fill=\"#DC2626\"/><line x1=\"32\" y1=\"15\" x2=\"32\" y2=\"6\" stroke=\"#111827\" stroke-width=\"2.6\" stroke-linecap=\"round\"/><circle cx=\"32\" cy=\"6\" r=\"3.5\" fill=\"#DC2626\" stroke=\"#111827\" stroke-width=\"2\"/><line x1=\"49\" y1=\"45\" x2=\"53\" y2=\"23\" stroke=\"#92400E\" stroke-width=\"2.8\" stroke-linecap=\"round\"/><rect x=\"45\" y=\"16\" width=\"14\" height=\"9\" rx=\"2.5\" fill=\"#64748B\" stroke=\"#111827\" stroke-width=\"2.2\"/></svg>",
          "heroLabel": "Акула в кроссовках",
          "enemyLabel": "Краб-дрон",
          "itemLabel": "Золотая звезда",
          "goalLabel": "Небесный портал",
          "visualBrief": "Голубая акула в синих кроссовках на белой подошве"
        },
        "acts": [
          {
            "index": 0,
            "title": "Небесный разгон",
            "introLine": "Уходи от волны и перепрыгивай крабов-дронов!",
            "archetype": "run",
            "biome": "sky",
            "skyTop": "#7DD3FC",
            "skyBottom": "#E0F2FE",
            "groundTop": "#22C55E",
            "groundBody": "#B45309",
            "platColor": "#F59E0B",
            "worldWidth": 4505,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 500
            },
            "goal": {
              "x": 4390,
              "y": 363
            },
            "platforms": [
              {
                "id": "a0-start",
                "x": 0,
                "y": 560,
                "w": 340,
                "h": 80,
                "kind": "solid"
              },
              {
                "id": "a0-c0-g",
                "x": 405,
                "y": 552,
                "w": 330,
                "h": 70,
                "kind": "solid"
              },
              {
                "id": "a0-c0-qb1",
                "x": 480,
                "y": 450,
                "w": 46,
                "h": 36,
                "kind": "qblock",
                "qReward": "coins"
              },
              {
                "id": "a0-c0-qb2",
                "x": 585,
                "y": 450,
                "w": 46,
                "h": 36,
                "kind": "qblock",
                "qReward": "heart"
              },
              {
                "id": "a0-c0-top",
                "x": 505,
                "y": 372,
                "w": 140,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-in",
                "x": 795,
                "y": 484,
                "w": 145,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c1-step",
                "x": 1047,
                "y": 359,
                "w": 150,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-pk",
                "x": 1305,
                "y": 289,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-out",
                "x": 1515,
                "y": 389,
                "w": 170,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c2-in",
                "x": 1745,
                "y": 380,
                "w": 140,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c2-w1",
                "x": 1960,
                "y": 338,
                "w": 58,
                "h": 155,
                "kind": "solid"
              },
              {
                "id": "a0-c2-w2",
                "x": 2103,
                "y": 292,
                "w": 62,
                "h": 185,
                "kind": "solid"
              },
              {
                "id": "a0-c2-w3",
                "x": 2250,
                "y": 334,
                "w": 58,
                "h": 160,
                "kind": "solid"
              },
              {
                "id": "a0-c2-out",
                "x": 2390,
                "y": 380,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-in",
                "x": 2635,
                "y": 468,
                "w": 175,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-bnc",
                "x": 2720,
                "y": 452,
                "w": 64,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c3-mid",
                "x": 2850,
                "y": 358,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c3-sky",
                "x": 2850,
                "y": 253,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c3-out",
                "x": 3070,
                "y": 418,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-outcr",
                "x": 3150,
                "y": 382,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c4-s1",
                "x": 3315,
                "y": 382,
                "w": 145,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a0-c4-s2",
                "x": 3500,
                "y": 452,
                "w": 145,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a0-c4-s3",
                "x": 3685,
                "y": 527,
                "w": 225,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-bst",
                "x": 3710,
                "y": 513,
                "w": 84,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a0-c4-bnc",
                "x": 3830,
                "y": 511,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c4-out",
                "x": 3960,
                "y": 412,
                "w": 175,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-goalplat",
                "x": 4205,
                "y": 427,
                "w": 300,
                "h": 32,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a0-e0",
                "x": 1098,
                "y": 311,
                "w": 48,
                "h": 48,
                "speed": 84,
                "range": 41,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a0-e1",
                "x": 1358,
                "y": 241,
                "w": 48,
                "h": 48,
                "speed": 89,
                "range": 43,
                "fly": false,
                "behavior": "hop"
              },
              {
                "id": "a0-e2",
                "x": 1576,
                "y": 341,
                "w": 48,
                "h": 48,
                "speed": 89,
                "range": 51,
                "fly": false,
                "behavior": "patrol"
              }
            ],
            "items": [
              {
                "id": "a0-i0",
                "x": 255,
                "y": 526
              },
              {
                "id": "a0-i1",
                "x": 575,
                "y": 338
              },
              {
                "id": "a0-i2",
                "x": 867,
                "y": 450
              },
              {
                "id": "a0-i3",
                "x": 1815,
                "y": 346
              },
              {
                "id": "a0-i4",
                "x": 2678,
                "y": 434
              },
              {
                "id": "a0-i5",
                "x": 2927,
                "y": 324
              },
              {
                "id": "a0-i6",
                "x": 3116,
                "y": 384
              },
              {
                "id": "a0-i7",
                "x": 3387,
                "y": 348
              },
              {
                "id": "a0-i8",
                "x": 3572,
                "y": 418
              },
              {
                "id": "a0-i9",
                "x": 4280,
                "y": 393
              }
            ],
            "checkpoints": [
              {
                "id": "a0-cp1",
                "x": 2473,
                "y": 380
              },
              {
                "id": "a0-cp2",
                "x": 4038,
                "y": 412
              }
            ],
            "updrafts": [
              {
                "id": "a0-c1-up1",
                "x": 955,
                "y": 347,
                "w": 74,
                "h": 197,
                "power": 1540
              },
              {
                "id": "a0-c1-up2",
                "x": 1213,
                "y": 275,
                "w": 74,
                "h": 158,
                "power": 1520
              }
            ],
            "chests": [
              {
                "id": "a0-c2-ch",
                "x": 2134,
                "y": 292,
                "reward": "shield"
              },
              {
                "id": "a0-c3-ch",
                "x": 2927,
                "y": 253,
                "reward": "heart"
              }
            ],
            "twist": "speed_chase",
            "storyBubble": "Вперёд по небу!",
            "chaseSpeed": 118
          },
          {
            "index": 1,
            "title": "Коралловый паркур",
            "introLine": "Открывай водные мосты кнопками и ищи ключ!",
            "archetype": "obby",
            "biome": "underwater",
            "skyTop": "#0EA5E9",
            "skyBottom": "#BAE6FD",
            "groundTop": "#14B8A6",
            "groundBody": "#0F766E",
            "platColor": "#06B6D4",
            "worldWidth": 4980,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 485
            },
            "goal": {
              "x": 4865,
              "y": 428
            },
            "platforms": [
              {
                "id": "a1-start",
                "x": 0,
                "y": 545,
                "w": 260,
                "h": 48,
                "kind": "solid"
              },
              {
                "id": "a1-c0-z1",
                "x": 340,
                "y": 521,
                "w": 135,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c0-z2",
                "x": 555,
                "y": 469,
                "w": 135,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c0-z3",
                "x": 770,
                "y": 520,
                "w": 170,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c1-in",
                "x": 1005,
                "y": 510,
                "w": 185,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a1-c1-bridge",
                "x": 1195,
                "y": 510,
                "w": 540,
                "h": 22,
                "kind": "bridge",
                "triggerId": "a1-c1-br"
              },
              {
                "id": "a1-c1-out",
                "x": 1740,
                "y": 510,
                "w": 185,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a1-c1-top",
                "x": 1765,
                "y": 422,
                "w": 135,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c2-in",
                "x": 1985,
                "y": 545,
                "w": 135,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c2-floor",
                "x": 2130,
                "y": 563,
                "w": 195,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c2-wl",
                "x": 2165,
                "y": 289,
                "w": 46,
                "h": 200,
                "kind": "solid"
              },
              {
                "id": "a1-c2-wr",
                "x": 2327,
                "y": 337,
                "w": 46,
                "h": 200,
                "kind": "solid"
              },
              {
                "id": "a1-c2-out",
                "x": 2420,
                "y": 377,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-in",
                "x": 2665,
                "y": 340,
                "w": 140,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a1-c3-cr1",
                "x": 2815,
                "y": 340,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c3-cr2",
                "x": 2857,
                "y": 340,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a1-c3-wall",
                "x": 2903,
                "y": 168,
                "w": 46,
                "h": 200,
                "kind": "solid"
              },
              {
                "id": "a1-c3-pit",
                "x": 2810,
                "y": 495,
                "w": 335,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-bnc",
                "x": 3067,
                "y": 479,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a1-c3-out",
                "x": 3200,
                "y": 407,
                "w": 180,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c4-in",
                "x": 3440,
                "y": 493,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c4-bst",
                "x": 3530,
                "y": 479,
                "w": 96,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c4-sky1",
                "x": 3812,
                "y": 421,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c4-cr1",
                "x": 3832,
                "y": 385,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c4-cr2",
                "x": 3832,
                "y": 347,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a1-c4-bst2",
                "x": 3916,
                "y": 407,
                "w": 86,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c4-sky2",
                "x": 4227,
                "y": 407,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c4-out",
                "x": 4425,
                "y": 477,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-goalplat",
                "x": 4680,
                "y": 492,
                "w": 300,
                "h": 32,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a1-ef0",
                "x": 377,
                "y": 416,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              },
              {
                "id": "a1-ef1",
                "x": 564,
                "y": 364,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              },
              {
                "id": "a1-ef2",
                "x": 789,
                "y": 415,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              }
            ],
            "items": [
              {
                "id": "a1-i0",
                "x": 195,
                "y": 511
              },
              {
                "id": "a1-i1",
                "x": 1143,
                "y": 476
              },
              {
                "id": "a1-i2",
                "x": 2052,
                "y": 511
              },
              {
                "id": "a1-i3",
                "x": 2227,
                "y": 529
              },
              {
                "id": "a1-i4",
                "x": 2735,
                "y": 306
              },
              {
                "id": "a1-i5",
                "x": 2977,
                "y": 461
              },
              {
                "id": "a1-i6",
                "x": 3490,
                "y": 459
              },
              {
                "id": "a1-i7",
                "x": 4299,
                "y": 373
              },
              {
                "id": "a1-i8",
                "x": 4517,
                "y": 443
              },
              {
                "id": "a1-i9",
                "x": 4755,
                "y": 458
              }
            ],
            "checkpoints": [
              {
                "id": "a1-cp1",
                "x": 2460,
                "y": 377
              },
              {
                "id": "a1-cp2",
                "x": 3281,
                "y": 407
              }
            ],
            "switches": [
              {
                "id": "a1-c1-sw",
                "x": 1065,
                "y": 510,
                "targetId": "a1-c1-br"
              }
            ],
            "chests": [
              {
                "id": "a1-c1-ch",
                "x": 1832,
                "y": 422,
                "reward": "shield"
              },
              {
                "id": "a1-c2-ch",
                "x": 2510,
                "y": 377,
                "reward": "shield"
              }
            ],
            "twist": "classic",
            "storyBubble": "Плывём к ключу!"
          },
          {
            "index": 2,
            "title": "Арена Мега-Краба",
            "introLine": "Перепрыгни Мега-Краба и атакуй сверху!",
            "archetype": "boss",
            "biome": "sky",
            "skyTop": "#7DD3FC",
            "skyBottom": "#E0F2FE",
            "groundTop": "#22C55E",
            "groundBody": "#B45309",
            "platColor": "#F59E0B",
            "worldWidth": 1120,
            "worldHeight": 480,
            "spawn": {
              "x": 70,
              "y": 360
            },
            "goal": {
              "x": 1010,
              "y": 356
            },
            "platforms": [
              {
                "id": "a2-arena",
                "x": 0,
                "y": 420,
                "w": 1120,
                "h": 60,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [],
            "items": [],
            "checkpoints": [],
            "boss": {
              "name": "Мега-Краб",
              "x": 720,
              "y": 342,
              "w": 78,
              "h": 78,
              "hp": 8,
              "pattern": "hop"
            },
            "twist": "boss_rush",
            "storyBubble": "Главный бой!"
          }
        ]
      }
    }
  },
  {
    "id": "sample-sticker-capybara-ninja",
    "definition": {
      "mode": "platformer",
      "subgenre": "classic",
      "title": "Капибара-Ниндзя и Мандарины",
      "summary": "Капибара-ниндзя в ночи пробирается через тёмный лес и древнюю башню к Королеве Ос.",
      "introLine": "Капибара поправляет повязку и зажигает фонарик в ночном лесу!",
      "victoryLine": "Мандарины спасены, Капибара-Ниндзя празднует победу!",
      "genre": "Стикер-платформер",
      "themeId": "magic-forest",
      "accentColor": "#F97316",
      "coverArt": "dino",
      "controlsHint": "Стик — бег и удар вниз, A — двойной прыжок и от стен, B — действие",
      "difficulty": "normal",
      "palette": {
        "sky": "#BAE6FD",
        "ground": "#10B981",
        "platform": "#14B8A6",
        "accent": "#F97316",
        "hazard": "#EF4444"
      },
      "hero": {
        "name": "Капибара-Ниндзя",
        "sprite": "capybara",
        "color": "#D97706",
        "speed": 80,
        "jumpForce": 160,
        "gravity": 320,
        "maxJumps": 1,
        "dashEnabled": true,
        "action": "dash",
        "hat": "none",
        "accessory": "none"
      },
      "stickerPlatformer": {
        "version": 2,
        "heroName": "Капибара-Ниндзя",
        "ability": "dash",
        "speed": 265,
        "jumpPower": 562,
        "gravity": 1280,
        "levelSeed": 5200,
        "twist": "dark_lantern",
        "ambient": "night",
        "lives": 3,
        "victoryLine": "Мандарины спасены, Королева Ос повержена!",
        "sprites": {
          "heroSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"59\" rx=\"15\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><rect x=\"22\" y=\"41\" width=\"20\" height=\"12\" rx=\"6\" fill=\"#B45309\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><rect x=\"22\" y=\"42\" width=\"20\" height=\"4\" fill=\"#EF4444\" stroke=\"#1F2329\" stroke-width=\"1.8\"/><circle cx=\"19\" cy=\"46\" r=\"3.2\" fill=\"#D97706\" stroke=\"#1F2329\" stroke-width=\"2.1\"/><circle cx=\"45\" cy=\"46\" r=\"3.2\" fill=\"#D97706\" stroke=\"#1F2329\" stroke-width=\"2.1\"/><rect x=\"23\" y=\"52\" width=\"6.5\" height=\"6\" rx=\"2.8\" fill=\"#78350F\" stroke=\"#1F2329\" stroke-width=\"2.1\"/><rect x=\"34.5\" y=\"52\" width=\"6.5\" height=\"6\" rx=\"2.8\" fill=\"#78350F\" stroke=\"#1F2329\" stroke-width=\"2.1\"/><circle cx=\"21\" cy=\"19\" r=\"4.6\" fill=\"#B45309\" stroke=\"#1F2329\" stroke-width=\"2.3\"/><circle cx=\"43\" cy=\"19\" r=\"4.6\" fill=\"#B45309\" stroke=\"#1F2329\" stroke-width=\"2.3\"/><ellipse cx=\"32\" cy=\"29\" rx=\"17\" ry=\"13.5\" fill=\"#D97706\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><ellipse cx=\"38\" cy=\"34\" rx=\"9\" ry=\"6.5\" fill=\"#B45309\" stroke=\"#1F2329\" stroke-width=\"2\"/><ellipse cx=\"42\" cy=\"32.5\" rx=\"2.6\" ry=\"1.8\" fill=\"#1F2329\"/><path d=\"M16 21 Q32 23 48 21 V26 Q32 28 16 26 Z\" fill=\"#EF4444\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><path d=\"M16 23 L7 18 L9 25 Z\" fill=\"#EF4444\" stroke=\"#1F2329\" stroke-width=\"2\" stroke-linejoin=\"round\"/><circle cx=\"27.5\" cy=\"28\" r=\"2.9\" fill=\"#1F2329\"/><circle cx=\"28.4\" cy=\"27\" r=\"1\" fill=\"#FFFFFF\"/><circle cx=\"38.5\" cy=\"28\" r=\"2.9\" fill=\"#1F2329\"/><circle cx=\"39.4\" cy=\"27\" r=\"1\" fill=\"#FFFFFF\"/><circle cx=\"32\" cy=\"14\" r=\"5\" fill=\"#FB923C\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><path d=\"M32 9 L35 6.5\" stroke=\"#16A34A\" stroke-width=\"2.4\" stroke-linecap=\"round\"/></svg>",
          "enemySvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"56\" rx=\"14\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><ellipse cx=\"24\" cy=\"17\" rx=\"9\" ry=\"5.5\" fill=\"#E0F2FE\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><ellipse cx=\"40\" cy=\"17\" rx=\"9\" ry=\"5.5\" fill=\"#E0F2FE\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><ellipse cx=\"32\" cy=\"34\" rx=\"17\" ry=\"13\" fill=\"#FACC15\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><path d=\"M24 22 V46 M33 21 V47\" stroke=\"#1F2329\" stroke-width=\"3.4\"/><circle cx=\"41.5\" cy=\"31\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#1F2329\" stroke-width=\"1.8\"/><circle cx=\"42\" cy=\"31\" r=\"1.6\" fill=\"#EF4444\"/><path d=\"M15 34 L9 37 L15 39 Z\" fill=\"#1F2329\"/></svg>",
          "itemSvg": "<svg viewBox=\"0 0 64 64\"><circle cx=\"32\" cy=\"35\" r=\"18\" fill=\"#F97316\" stroke=\"#1F2329\" stroke-width=\"2.6\"/><ellipse cx=\"25\" cy=\"28\" rx=\"4.5\" ry=\"2.5\" fill=\"#FFEDD5\"/><path d=\"M32 17 Q38 10 44 14 Q38 20 32 17 Z\" fill=\"#22C55E\" stroke=\"#1F2329\" stroke-width=\"2.2\"/></svg>",
          "goalSvg": "<svg viewBox=\"0 0 64 64\"><rect x=\"14\" y=\"16\" width=\"8\" height=\"42\" rx=\"3\" fill=\"#DC2626\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><rect x=\"42\" y=\"16\" width=\"8\" height=\"42\" rx=\"3\" fill=\"#DC2626\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><path d=\"M8 18 L56 18 L50 10 L14 10 Z\" fill=\"#EF4444\" stroke=\"#1F2329\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><rect x=\"22\" y=\"28\" width=\"20\" height=\"30\" fill=\"#FDE047\" opacity=\"0.45\"/></svg>",
          "bossSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"58\" rx=\"15\" ry=\"3.5\" fill=\"#111827\" opacity=\"0.18\"/><path d=\"M17 28 Q5 18 9 35 Q13 40 19 36 Z\" fill=\"#E0F2FE\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><path d=\"M47 28 Q59 18 55 35 Q51 40 45 36 Z\" fill=\"#E0F2FE\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><polygon points=\"10,32 17,28 17,36\" fill=\"#111827\"/><ellipse cx=\"34\" cy=\"32\" rx=\"18\" ry=\"14\" fill=\"#FACC15\" stroke=\"#111827\" stroke-width=\"2.8\"/><rect x=\"27\" y=\"19\" width=\"5\" height=\"26\" fill=\"#1E293B\"/><rect x=\"37\" y=\"20\" width=\"5\" height=\"24\" fill=\"#1E293B\"/><ellipse cx=\"34\" cy=\"32\" rx=\"18\" ry=\"14\" fill=\"none\" stroke=\"#111827\" stroke-width=\"2.8\"/><circle cx=\"26\" cy=\"29\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"38\" cy=\"29\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"27\" cy=\"29\" r=\"1.6\" fill=\"#111827\"/><circle cx=\"39\" cy=\"29\" r=\"1.6\" fill=\"#111827\"/><path d=\"M22 24 L29 27 M42 24 L35 27\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><path d=\"M27 37 Q32 34 37 37\" fill=\"none\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><polygon points=\"21,15 24,5 32,11 40,5 43,15\" fill=\"#FACC15\" stroke=\"#111827\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M46 36 L57 18 L59 20 L48 38 Z\" fill=\"#E2E8F0\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><line x1=\"43\" y1=\"33\" x2=\"51\" y2=\"39\" stroke=\"#FACC15\" stroke-width=\"3\" stroke-linecap=\"round\"/></svg>",
          "heroLabel": "Капибара-Ниндзя",
          "enemyLabel": "Оса-бот",
          "itemLabel": "Мандарин",
          "goalLabel": "Ворота храма",
          "visualBrief": "Рыжая капибара в красной повязке ниндзя"
        },
        "acts": [
          {
            "index": 0,
            "title": "Ночной сад",
            "introLine": "Рывком проносись мимо дозорных ос и пушек!",
            "archetype": "run",
            "biome": "forest",
            "skyTop": "#BAE6FD",
            "skyBottom": "#ECFDF5",
            "groundTop": "#10B981",
            "groundBody": "#78350F",
            "platColor": "#14B8A6",
            "worldWidth": 4930,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 500
            },
            "goal": {
              "x": 4815,
              "y": 316
            },
            "platforms": [
              {
                "id": "a0-start",
                "x": 0,
                "y": 560,
                "w": 340,
                "h": 80,
                "kind": "solid"
              },
              {
                "id": "a0-c0-g",
                "x": 405,
                "y": 485,
                "w": 330,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c0-qb1",
                "x": 480,
                "y": 383,
                "w": 46,
                "h": 36,
                "kind": "qblock",
                "qReward": "coins"
              },
              {
                "id": "a0-c0-qb2",
                "x": 585,
                "y": 383,
                "w": 46,
                "h": 36,
                "kind": "qblock",
                "qReward": "shield"
              },
              {
                "id": "a0-c0-top",
                "x": 505,
                "y": 305,
                "w": 140,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-in",
                "x": 795,
                "y": 413,
                "w": 175,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c1-bnc",
                "x": 880,
                "y": 397,
                "w": 64,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c1-mid",
                "x": 1010,
                "y": 303,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-sky",
                "x": 1010,
                "y": 198,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-out",
                "x": 1230,
                "y": 363,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c1-outcr",
                "x": 1310,
                "y": 327,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c2-p1",
                "x": 1480,
                "y": 331,
                "w": 125,
                "h": 120,
                "kind": "solid"
              },
              {
                "id": "a0-c2-p2",
                "x": 1665,
                "y": 273,
                "w": 112,
                "h": 145,
                "kind": "solid"
              },
              {
                "id": "a0-c2-p3",
                "x": 1837,
                "y": 219,
                "w": 120,
                "h": 170,
                "kind": "solid"
              },
              {
                "id": "a0-c2-out",
                "x": 2020,
                "y": 291,
                "w": 180,
                "h": 115,
                "kind": "solid"
              },
              {
                "id": "a0-c3-in",
                "x": 2260,
                "y": 405,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-hi",
                "x": 2495,
                "y": 360,
                "w": 160,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a0-c3-out",
                "x": 2710,
                "y": 405,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-cr1",
                "x": 2520,
                "y": 324,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c4-in",
                "x": 2955,
                "y": 517,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-bst",
                "x": 3020,
                "y": 503,
                "w": 88,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a0-c4-sky1",
                "x": 3240,
                "y": 421,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c4-cr1",
                "x": 3317,
                "y": 385,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c4-cr2",
                "x": 3317,
                "y": 347,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a0-c4-sky2",
                "x": 3510,
                "y": 405,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c4-low1",
                "x": 3220,
                "y": 529,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c4-low2",
                "x": 3440,
                "y": 523,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c4-out",
                "x": 3660,
                "y": 517,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c5-in",
                "x": 3905,
                "y": 558,
                "w": 155,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c5-sky",
                "x": 4165,
                "y": 290,
                "w": 175,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c5-out",
                "x": 4395,
                "y": 365,
                "w": 165,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-goalplat",
                "x": 4630,
                "y": 380,
                "w": 300,
                "h": 32,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a0-e0",
                "x": 3958,
                "y": 510,
                "w": 48,
                "h": 48,
                "speed": 81,
                "range": 43,
                "fly": false,
                "behavior": "shooter"
              },
              {
                "id": "a0-e1",
                "x": 4453,
                "y": 317,
                "w": 48,
                "h": 48,
                "speed": 82,
                "range": 48,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a0-e2",
                "x": 1063,
                "y": 255,
                "w": 48,
                "h": 48,
                "speed": 89,
                "range": 43,
                "fly": false,
                "behavior": "shooter"
              }
            ],
            "items": [
              {
                "id": "a0-i0",
                "x": 255,
                "y": 526
              },
              {
                "id": "a0-i1",
                "x": 575,
                "y": 271
              },
              {
                "id": "a0-i2",
                "x": 838,
                "y": 379
              },
              {
                "id": "a0-i3",
                "x": 1276,
                "y": 329
              },
              {
                "id": "a0-i4",
                "x": 1542,
                "y": 297
              },
              {
                "id": "a0-i5",
                "x": 1721,
                "y": 239
              },
              {
                "id": "a0-i6",
                "x": 2615,
                "y": 326
              },
              {
                "id": "a0-i7",
                "x": 3286,
                "y": 387
              },
              {
                "id": "a0-i8",
                "x": 3582,
                "y": 371
              },
              {
                "id": "a0-i9",
                "x": 3292,
                "y": 495
              },
              {
                "id": "a0-i10",
                "x": 3512,
                "y": 489
              },
              {
                "id": "a0-i11",
                "x": 4252,
                "y": 256
              }
            ],
            "checkpoints": [
              {
                "id": "a0-cp1",
                "x": 2101,
                "y": 291
              },
              {
                "id": "a0-cp2",
                "x": 3743,
                "y": 517
              }
            ],
            "updrafts": [
              {
                "id": "a0-c5-up",
                "x": 4073,
                "y": 270,
                "w": 76,
                "h": 353,
                "power": 1520
              }
            ],
            "chests": [
              {
                "id": "a0-c1-ch",
                "x": 1087,
                "y": 198,
                "reward": "heart"
              },
              {
                "id": "a0-c2-ch",
                "x": 1897,
                "y": 219,
                "reward": "heart"
              }
            ],
            "traps": [
              {
                "id": "a0-c3-cn",
                "kind": "cannon",
                "x": 2825,
                "y": 405,
                "dir": -1,
                "period": 3.1,
                "phase": 0
              }
            ],
            "twist": "dark_lantern",
            "storyBubble": "Свет фонаря!"
          },
          {
            "index": 1,
            "title": "Башня Ниндзя",
            "introLine": "Какой этаж выше? Оттолкнувшись от стен, забери ключ!",
            "archetype": "tower",
            "biome": "desert",
            "skyTop": "#FDE68A",
            "skyBottom": "#FFFBEB",
            "groundTop": "#F59E0B",
            "groundBody": "#92400E",
            "platColor": "#D97706",
            "worldWidth": 1120,
            "worldHeight": 1970,
            "spawn": {
              "x": 985,
              "y": 1830
            },
            "goal": {
              "x": 363,
              "y": 116
            },
            "platforms": [
              {
                "id": "a1-base",
                "x": 0,
                "y": 1890,
                "w": 1120,
                "h": 80,
                "kind": "solid"
              },
              {
                "id": "a1-t0",
                "x": 815,
                "y": 1786,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-t1",
                "x": 568,
                "y": 1682,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-t2",
                "x": 805,
                "y": 1578,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-t3",
                "x": 558,
                "y": 1474,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-t4",
                "x": 278,
                "y": 1318,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-t5",
                "x": 148,
                "y": 1214,
                "w": 185,
                "h": 22,
                "kind": "moving",
                "moveAxis": "x",
                "moveRange": 48,
                "moveSpeed": 62
              },
              {
                "id": "a1-t6",
                "x": 308,
                "y": 1110,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-tb6",
                "x": 370,
                "y": 1094,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a1-t7",
                "x": 568,
                "y": 908,
                "w": 185,
                "h": 22,
                "kind": "crumbling"
              },
              {
                "id": "a1-t8",
                "x": 318,
                "y": 804,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-t9",
                "x": 578,
                "y": 700,
                "w": 185,
                "h": 22,
                "kind": "moving",
                "moveAxis": "x",
                "moveRange": 48,
                "moveSpeed": 62
              },
              {
                "id": "a1-t10",
                "x": 308,
                "y": 596,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-t11",
                "x": 643,
                "y": 492,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-tbst11",
                "x": 694,
                "y": 478,
                "w": 84,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-t12",
                "x": 248,
                "y": 388,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-t13",
                "x": 558,
                "y": 284,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-twm0",
                "x": 566,
                "y": 1270,
                "w": 44,
                "h": 158,
                "kind": "solid"
              },
              {
                "id": "a1-twm1",
                "x": 700,
                "y": 1270,
                "w": 44,
                "h": 158,
                "kind": "solid"
              },
              {
                "id": "a1-top",
                "x": 173,
                "y": 180,
                "w": 340,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-tw1",
                "x": 328,
                "y": 1670,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-tqb1",
                "x": 378,
                "y": 1568,
                "w": 46,
                "h": 36,
                "kind": "qblock",
                "qReward": "shield"
              },
              {
                "id": "a1-twall0",
                "x": 198,
                "y": 677,
                "w": 44,
                "h": 175,
                "kind": "solid"
              },
              {
                "id": "a1-twall1",
                "x": 188,
                "y": 459,
                "w": 44,
                "h": 185,
                "kind": "solid"
              },
              {
                "id": "a1-tcr1",
                "x": 833,
                "y": 1542,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-tcr2",
                "x": 873,
                "y": 1542,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a1-ef0",
                "x": 871,
                "y": 1681,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              },
              {
                "id": "a1-ef1",
                "x": 652,
                "y": 1577,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              },
              {
                "id": "a1-ef2",
                "x": 849,
                "y": 1473,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              }
            ],
            "items": [
              {
                "id": "a1-i0",
                "x": 560,
                "y": 1856
              }
            ],
            "checkpoints": [
              {
                "id": "a1-tcp1",
                "x": 361,
                "y": 1318
              },
              {
                "id": "a1-tcp2",
                "x": 391,
                "y": 596
              }
            ],
            "updrafts": [
              {
                "id": "a1-tup1",
                "x": 28,
                "y": 388,
                "w": 76,
                "h": 352,
                "power": 1520
              }
            ],
            "keys": [
              {
                "id": "a1-tk1",
                "x": 411,
                "y": 762
              }
            ],
            "traps": [
              {
                "id": "a1-ttr1",
                "kind": "pendulum",
                "x": 341,
                "y": 286,
                "length": 74,
                "swingAngle": 0.65,
                "period": 3.2,
                "phase": 0.5
              }
            ],
            "twist": "classic",
            "storyBubble": "Выше по стенам!"
          },
          {
            "index": 2,
            "title": "Святилище Ос",
            "introLine": "Увернись от пикирующей Королевы Ос и атакуй сверху!",
            "archetype": "boss",
            "biome": "forest",
            "skyTop": "#BAE6FD",
            "skyBottom": "#ECFDF5",
            "groundTop": "#10B981",
            "groundBody": "#78350F",
            "platColor": "#14B8A6",
            "worldWidth": 1120,
            "worldHeight": 480,
            "spawn": {
              "x": 70,
              "y": 360
            },
            "goal": {
              "x": 1010,
              "y": 356
            },
            "platforms": [
              {
                "id": "a2-arena",
                "x": 0,
                "y": 420,
                "w": 1120,
                "h": 60,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [],
            "items": [],
            "checkpoints": [],
            "boss": {
              "name": "Королева Ос",
              "x": 720,
              "y": 342,
              "w": 78,
              "h": 78,
              "hp": 8,
              "pattern": "swoop"
            },
            "twist": "boss_rush",
            "storyBubble": "Королева близко!"
          }
        ]
      }
    }
  },
  {
    "id": "sample-sticker-block-crafter",
    "definition": {
      "mode": "platformer",
      "subgenre": "classic",
      "title": "Блок-Крафтер: Алмазная Башня",
      "summary": "Блочный герой штурмует ледяную крепость с кнопками-мостами, батутами и Королём Слаймов.",
      "introLine": "Крафтер берёт алмазный меч и входит в ледяную башню!",
      "victoryLine": "Алмазная Башня покорена, сундук с сокровищами открыт!",
      "genre": "Стикер-платформер",
      "themeId": "pirates",
      "accentColor": "#0EA5E9",
      "coverArt": "castle",
      "controlsHint": "Стик — бег и удар вниз, A — двойной прыжок и от стен, B — действие",
      "difficulty": "normal",
      "palette": {
        "sky": "#CBD5E1",
        "ground": "#64748B",
        "platform": "#94A3B8",
        "accent": "#0EA5E9",
        "hazard": "#EF4444"
      },
      "hero": {
        "name": "Блочный Крафтер",
        "sprite": "knight",
        "color": "#22D3EE",
        "speed": 80,
        "jumpForce": 160,
        "gravity": 320,
        "maxJumps": 2,
        "dashEnabled": false,
        "action": "dash",
        "hat": "helmet",
        "accessory": "none"
      },
      "stickerPlatformer": {
        "version": 2,
        "heroName": "Блочный Крафтер",
        "ability": "double_jump",
        "speed": 265,
        "jumpPower": 562,
        "gravity": 1280,
        "levelSeed": 6300,
        "twist": "ice_slip",
        "ambient": "adventure",
        "lives": 3,
        "victoryLine": "Алмазная Башня покорена!",
        "sprites": {
          "heroSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"59\" rx=\"15\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><rect x=\"21\" y=\"36\" width=\"22\" height=\"15\" rx=\"3\" fill=\"#0EA5E9\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><rect x=\"14\" y=\"37\" width=\"6.5\" height=\"12\" rx=\"2.5\" fill=\"#FDBA74\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"43.5\" y=\"37\" width=\"6.5\" height=\"12\" rx=\"2.5\" fill=\"#FDBA74\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"22\" y=\"50\" width=\"8.5\" height=\"8\" rx=\"2\" fill=\"#2563EB\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"33.5\" y=\"50\" width=\"8.5\" height=\"8\" rx=\"2\" fill=\"#2563EB\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"17\" y=\"11\" width=\"30\" height=\"25\" rx=\"5\" fill=\"#FDBA74\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><path d=\"M16 19 V12 Q16 8 20 8 H44 Q48 8 48 12 V19 H39 V14 H25 V19 Z\" fill=\"#22D3EE\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><rect x=\"22\" y=\"22\" width=\"6\" height=\"6\" rx=\"1.5\" fill=\"#FFFFFF\" stroke=\"#1F2329\" stroke-width=\"1.6\"/><rect x=\"36\" y=\"22\" width=\"6\" height=\"6\" rx=\"1.5\" fill=\"#FFFFFF\" stroke=\"#1F2329\" stroke-width=\"1.6\"/><rect x=\"24\" y=\"23.5\" width=\"3.2\" height=\"3.5\" fill=\"#0284C7\"/><rect x=\"37\" y=\"23.5\" width=\"3.2\" height=\"3.5\" fill=\"#0284C7\"/><path d=\"M28 31 Q32 34 36 31\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"2\" stroke-linecap=\"round\"/></svg>",
          "enemySvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"56\" rx=\"15\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><path d=\"M16 46 Q16 20 32 18 Q48 20 48 46 Q48 52 32 52 Q16 52 16 46 Z\" fill=\"#4ADE80\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><ellipse cx=\"24\" cy=\"27\" rx=\"4\" ry=\"2.2\" fill=\"#BBF7D0\"/><circle cx=\"26\" cy=\"33\" r=\"3.4\" fill=\"#1F2329\"/><circle cx=\"38\" cy=\"33\" r=\"3.4\" fill=\"#1F2329\"/><circle cx=\"27\" cy=\"31.8\" r=\"1.2\" fill=\"#FFFFFF\"/><circle cx=\"39\" cy=\"31.8\" r=\"1.2\" fill=\"#FFFFFF\"/><path d=\"M28 40 Q32 43 36 40\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"2.2\" stroke-linecap=\"round\"/></svg>",
          "itemSvg": "<svg viewBox=\"0 0 64 64\"><polygon points=\"32,10 52,26 32,54 12,26\" fill=\"#22D3EE\" stroke=\"#1F2329\" stroke-width=\"2.6\" stroke-linejoin=\"round\"/><polygon points=\"32,10 42,26 32,54 22,26\" fill=\"#A5F3FC\" opacity=\"0.7\"/></svg>",
          "goalSvg": "<svg viewBox=\"0 0 64 64\"><rect x=\"14\" y=\"22\" width=\"36\" height=\"30\" rx=\"5\" fill=\"#B45309\" stroke=\"#1F2329\" stroke-width=\"2.6\"/><rect x=\"14\" y=\"22\" width=\"36\" height=\"11\" rx=\"4\" fill=\"#F59E0B\" stroke=\"#1F2329\" stroke-width=\"2.6\"/><rect x=\"28\" y=\"30\" width=\"8\" height=\"9\" rx=\"2\" fill=\"#FDE047\" stroke=\"#1F2329\" stroke-width=\"2.3\"/></svg>",
          "bossSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"58\" rx=\"15\" ry=\"3.5\" fill=\"#111827\" opacity=\"0.18\"/><rect x=\"21\" y=\"40\" width=\"22\" height=\"12\" rx=\"3\" fill=\"#94A3B8\" stroke=\"#111827\" stroke-width=\"2.2\"/><rect x=\"17\" y=\"12\" width=\"30\" height=\"30\" rx=\"5\" fill=\"#38BDF8\" stroke=\"#111827\" stroke-width=\"2.8\"/><rect x=\"20\" y=\"42\" width=\"24\" height=\"11\" rx=\"3\" fill=\"#FEF3C7\" stroke=\"#111827\" stroke-width=\"2.4\"/><ellipse cx=\"24\" cy=\"17\" rx=\"4\" ry=\"2\" fill=\"#FFFFFF\" opacity=\"0.25\"/><circle cx=\"26\" cy=\"25\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"38\" cy=\"25\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"27\" cy=\"25\" r=\"1.6\" fill=\"#111827\"/><circle cx=\"39\" cy=\"25\" r=\"1.6\" fill=\"#111827\"/><path d=\"M22 20 L29 23 M42 20 L35 23\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><path d=\"M27 33 Q32 30 37 33\" fill=\"none\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><polygon points=\"21,15 24,5 32,11 40,5 43,15\" fill=\"#FACC15\" stroke=\"#111827\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><line x1=\"51\" y1=\"46\" x2=\"51\" y2=\"18\" stroke=\"#FACC15\" stroke-width=\"2.8\" stroke-linecap=\"round\"/><path d=\"M46 21 V15 M51 20 V13 M56 21 V15 M46 21 H56\" fill=\"none\" stroke=\"#FACC15\" stroke-width=\"2.4\" stroke-linecap=\"round\"/></svg>",
          "heroLabel": "Блочный Крафтер",
          "enemyLabel": "Блок-Слайм",
          "itemLabel": "Алмаз",
          "goalLabel": "Сундук",
          "visualBrief": "Квадратный герой в голубой алмазной броне"
        },
        "acts": [
          {
            "index": 0,
            "title": "Подъём в крепость",
            "introLine": "Нажимай кнопки мостов и взбирайся по стенам!",
            "archetype": "tower",
            "biome": "castle",
            "skyTop": "#CBD5E1",
            "skyBottom": "#F1F5F9",
            "groundTop": "#64748B",
            "groundBody": "#334155",
            "platColor": "#94A3B8",
            "worldWidth": 1120,
            "worldHeight": 1716,
            "spawn": {
              "x": 95,
              "y": 1576
            },
            "goal": {
              "x": 443,
              "y": 116
            },
            "platforms": [
              {
                "id": "a0-base",
                "x": 0,
                "y": 1636,
                "w": 1120,
                "h": 80,
                "kind": "solid"
              },
              {
                "id": "a0-t0",
                "x": 75,
                "y": 1532,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t1",
                "x": 228,
                "y": 1428,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t2",
                "x": 75,
                "y": 1324,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t3",
                "x": 218,
                "y": 1220,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-tb3",
                "x": 280,
                "y": 1204,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-t4",
                "x": 83,
                "y": 1116,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t5",
                "x": 73,
                "y": 1012,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t6",
                "x": 80,
                "y": 908,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t7",
                "x": 828,
                "y": 804,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t8",
                "x": 718,
                "y": 700,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t9",
                "x": 865,
                "y": 596,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t10",
                "x": 718,
                "y": 492,
                "w": 185,
                "h": 22,
                "kind": "moving",
                "moveAxis": "x",
                "moveRange": 48,
                "moveSpeed": 62
              },
              {
                "id": "a0-t11",
                "x": 828,
                "y": 388,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t12",
                "x": 638,
                "y": 284,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-top",
                "x": 253,
                "y": 180,
                "w": 340,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-tbr1",
                "x": 270,
                "y": 908,
                "w": 540,
                "h": 22,
                "kind": "bridge",
                "triggerId": "a0-tbr1"
              },
              {
                "id": "a0-talc1",
                "x": 815,
                "y": 908,
                "w": 160,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-twall0",
                "x": 1044,
                "y": 1197,
                "w": 44,
                "h": 175,
                "kind": "solid"
              },
              {
                "id": "a0-twall1",
                "x": 598,
                "y": 355,
                "w": 44,
                "h": 185,
                "kind": "solid"
              },
              {
                "id": "a0-tcr1",
                "x": 103,
                "y": 1288,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-tcr2",
                "x": 143,
                "y": 1288,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a0-e0",
                "x": 896,
                "y": 340,
                "w": 48,
                "h": 48,
                "speed": 82,
                "range": 58,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a0-e1",
                "x": 896,
                "y": 756,
                "w": 48,
                "h": 48,
                "speed": 79,
                "range": 58,
                "fly": false,
                "behavior": "hop"
              },
              {
                "id": "a0-ef2",
                "x": 302,
                "y": 1323,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              }
            ],
            "items": [
              {
                "id": "a0-i0",
                "x": 560,
                "y": 1602
              },
              {
                "id": "a0-i1",
                "x": 180,
                "y": 1498
              },
              {
                "id": "a0-i2",
                "x": 232,
                "y": 1290
              },
              {
                "id": "a0-i3",
                "x": 165,
                "y": 978
              },
              {
                "id": "a0-i4",
                "x": 218,
                "y": 874
              },
              {
                "id": "a0-i5",
                "x": 338,
                "y": 146
              }
            ],
            "checkpoints": [
              {
                "id": "a0-tcp1",
                "x": 166,
                "y": 1116
              },
              {
                "id": "a0-tcp2",
                "x": 948,
                "y": 596
              }
            ],
            "updrafts": [
              {
                "id": "a0-tup1",
                "x": 28,
                "y": 388,
                "w": 76,
                "h": 352,
                "power": 1520
              }
            ],
            "keys": [
              {
                "id": "a0-tk1",
                "x": 811,
                "y": 658
              }
            ],
            "switches": [
              {
                "id": "a0-tsw1",
                "x": 128,
                "y": 908,
                "targetId": "a0-tbr1"
              }
            ],
            "chests": [
              {
                "id": "a0-tch1",
                "x": 895,
                "y": 908,
                "reward": "heart"
              }
            ],
            "traps": [
              {
                "id": "a0-ttr1",
                "kind": "pendulum",
                "x": 731,
                "y": 182,
                "length": 74,
                "swingAngle": 0.65,
                "period": 3.2,
                "phase": 0.5
              }
            ],
            "twist": "ice_slip",
            "storyBubble": "Осторожно, лёд!"
          },
          {
            "index": 1,
            "title": "Ледяной обби-мост",
            "introLine": "Разбивай хрупкие блоки и обходи стрелков на снегу!",
            "archetype": "obby",
            "biome": "snow",
            "skyTop": "#93C5FD",
            "skyBottom": "#F0F9FF",
            "groundTop": "#E0F2FE",
            "groundBody": "#475569",
            "platColor": "#38BDF8",
            "worldWidth": 4936,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 485
            },
            "goal": {
              "x": 4821,
              "y": 300
            },
            "platforms": [
              {
                "id": "a1-start",
                "x": 0,
                "y": 545,
                "w": 260,
                "h": 48,
                "kind": "solid"
              },
              {
                "id": "a1-c0-launch",
                "x": 325,
                "y": 545,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c0-boost",
                "x": 385,
                "y": 531,
                "w": 96,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c0-land",
                "x": 605,
                "y": 521,
                "w": 210,
                "h": 28,
                "kind": "solid"
              },
              {
                "id": "a1-c1-in",
                "x": 875,
                "y": 481,
                "w": 175,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c1-bst",
                "x": 920,
                "y": 467,
                "w": 86,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c1-cr1",
                "x": 1105,
                "y": 469,
                "w": 118,
                "h": 22,
                "kind": "crumbling"
              },
              {
                "id": "a1-c1-cr2",
                "x": 1277,
                "y": 453,
                "w": 118,
                "h": 22,
                "kind": "crumbling"
              },
              {
                "id": "a1-c1-cr3",
                "x": 1449,
                "y": 471,
                "w": 118,
                "h": 22,
                "kind": "crumbling"
              },
              {
                "id": "a1-c1-out",
                "x": 1621,
                "y": 481,
                "w": 175,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c2-in",
                "x": 1856,
                "y": 427,
                "w": 135,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c2-w1",
                "x": 2041,
                "y": 389,
                "w": 52,
                "h": 165,
                "kind": "solid"
              },
              {
                "id": "a1-c2-floor",
                "x": 2098,
                "y": 462,
                "w": 108,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a1-c2-w2",
                "x": 2211,
                "y": 229,
                "w": 54,
                "h": 200,
                "kind": "solid"
              },
              {
                "id": "a1-c2-w3",
                "x": 2341,
                "y": 292,
                "w": 54,
                "h": 170,
                "kind": "solid"
              },
              {
                "id": "a1-c2-out",
                "x": 2471,
                "y": 352,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-in",
                "x": 2716,
                "y": 400,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-bnc",
                "x": 2806,
                "y": 384,
                "w": 64,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a1-c3-sky",
                "x": 2931,
                "y": 196,
                "w": 165,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c3-out",
                "x": 3151,
                "y": 214,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-outcr",
                "x": 3231,
                "y": 178,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c4-in",
                "x": 3396,
                "y": 365,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c4-bst",
                "x": 3486,
                "y": 351,
                "w": 96,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c4-sky1",
                "x": 3768,
                "y": 293,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c4-cr1",
                "x": 3788,
                "y": 257,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c4-cr2",
                "x": 3788,
                "y": 219,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a1-c4-bst2",
                "x": 3872,
                "y": 279,
                "w": 86,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c4-sky2",
                "x": 4183,
                "y": 279,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c4-out",
                "x": 4381,
                "y": 349,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-goalplat",
                "x": 4636,
                "y": 364,
                "w": 300,
                "h": 32,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a1-e0",
                "x": 1684,
                "y": 433,
                "w": 48,
                "h": 48,
                "speed": 87,
                "range": 53,
                "fly": false,
                "behavior": "hop"
              },
              {
                "id": "a1-e1",
                "x": 686,
                "y": 473,
                "w": 48,
                "h": 48,
                "speed": 85,
                "range": 68,
                "fly": false,
                "behavior": "shooter"
              },
              {
                "id": "a1-ef2",
                "x": 436,
                "y": 440,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              }
            ],
            "items": [
              {
                "id": "a1-i0",
                "x": 195,
                "y": 511
              },
              {
                "id": "a1-i1",
                "x": 1164,
                "y": 435
              },
              {
                "id": "a1-i2",
                "x": 1336,
                "y": 419
              },
              {
                "id": "a1-i3",
                "x": 1508,
                "y": 437
              },
              {
                "id": "a1-i4",
                "x": 1923,
                "y": 393
              },
              {
                "id": "a1-i5",
                "x": 2152,
                "y": 428
              },
              {
                "id": "a1-i6",
                "x": 2762,
                "y": 366
              },
              {
                "id": "a1-i7",
                "x": 3197,
                "y": 180
              },
              {
                "id": "a1-i8",
                "x": 3446,
                "y": 331
              },
              {
                "id": "a1-i9",
                "x": 4255,
                "y": 245
              },
              {
                "id": "a1-i10",
                "x": 4711,
                "y": 330
              }
            ],
            "checkpoints": [
              {
                "id": "a1-cp1",
                "x": 2554,
                "y": 352
              },
              {
                "id": "a1-cp2",
                "x": 4464,
                "y": 349
              }
            ],
            "chests": [
              {
                "id": "a1-c2-ch",
                "x": 2238,
                "y": 229,
                "reward": "boost"
              },
              {
                "id": "a1-c3-ch",
                "x": 3013,
                "y": 196,
                "reward": "boost"
              }
            ],
            "twist": "ice_slip",
            "storyBubble": "Снежный паркур!"
          },
          {
            "index": 2,
            "title": "Зал Короля Слаймов",
            "introLine": "Перепрыгни заряды Короля Слаймов и побей его сверху!",
            "archetype": "boss",
            "biome": "castle",
            "skyTop": "#CBD5E1",
            "skyBottom": "#F1F5F9",
            "groundTop": "#64748B",
            "groundBody": "#334155",
            "platColor": "#94A3B8",
            "worldWidth": 1120,
            "worldHeight": 480,
            "spawn": {
              "x": 70,
              "y": 360
            },
            "goal": {
              "x": 1010,
              "y": 356
            },
            "platforms": [
              {
                "id": "a2-arena",
                "x": 0,
                "y": 420,
                "w": 1120,
                "h": 60,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [],
            "items": [],
            "checkpoints": [],
            "boss": {
              "name": "Король Слаймов",
              "x": 720,
              "y": 342,
              "w": 78,
              "h": 78,
              "hp": 8,
              "pattern": "shoot"
            },
            "twist": "boss_rush",
            "storyBubble": "Король Слаймов!"
          }
        ]
      }
    }
  },
  {
    "id": "sample-sticker-space-cat",
    "definition": {
      "mode": "platformer",
      "subgenre": "classic",
      "title": "Космо-Кот: Орбита",
      "summary": "Кибер-Кот с лазерным бластером летит в невесомости по астероидам против Командира НЛО.",
      "introLine": "Космо-Кот заряжает бластер и выходит на орбиту!",
      "victoryLine": "Ракета заправлена, Космо-Кот летит к новым звёздам!",
      "genre": "Стикер-платформер",
      "themeId": "space",
      "accentColor": "#6366F1",
      "coverArt": "catPizza",
      "controlsHint": "Стик — бег и удар вниз, A — двойной прыжок и от стен, B — действие",
      "difficulty": "normal",
      "palette": {
        "sky": "#1E1B4B",
        "ground": "#38BDF8",
        "platform": "#818CF8",
        "accent": "#6366F1",
        "hazard": "#EF4444"
      },
      "hero": {
        "name": "Кибер-Кот",
        "sprite": "cat",
        "color": "#A5B4FC",
        "speed": 80,
        "jumpForce": 160,
        "gravity": 320,
        "maxJumps": 1,
        "dashEnabled": false,
        "action": "shoot",
        "hat": "none",
        "accessory": "none"
      },
      "stickerPlatformer": {
        "version": 2,
        "heroName": "Кибер-Кот",
        "ability": "shoot",
        "speed": 265,
        "jumpPower": 562,
        "gravity": 1280,
        "levelSeed": 7400,
        "twist": "low_gravity",
        "ambient": "space",
        "lives": 3,
        "victoryLine": "Командир НЛО побеждён, ракета стартует!",
        "sprites": {
          "heroSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"59\" rx=\"15\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><path d=\"M18 46 Q9 42 12 31\" fill=\"none\" stroke=\"#6366F1\" stroke-width=\"4.5\" stroke-linecap=\"round\"/><path d=\"M18 46 Q9 42 12 31\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"1.4\" stroke-linecap=\"round\" opacity=\"0.3\"/><rect x=\"23\" y=\"40\" width=\"18\" height=\"13\" rx=\"6\" fill=\"#6366F1\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><rect x=\"27\" y=\"43\" width=\"10\" height=\"6\" rx=\"2\" fill=\"#38BDF8\" stroke=\"#1F2329\" stroke-width=\"1.6\"/><circle cx=\"19.5\" cy=\"45\" r=\"3.2\" fill=\"#A5B4FC\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><circle cx=\"44.5\" cy=\"45\" r=\"3.2\" fill=\"#A5B4FC\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"23\" y=\"51\" width=\"7\" height=\"6\" rx=\"3\" fill=\"#4F46E5\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"34\" y=\"51\" width=\"7\" height=\"6\" rx=\"3\" fill=\"#4F46E5\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><path d=\"M17 24 L15 9 L27 17 Z\" fill=\"#818CF8\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M47 24 L49 9 L37 17 Z\" fill=\"#818CF8\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M18.5 21 L17 13 L24 17.5 Z\" fill=\"#F472B6\"/><path d=\"M45.5 21 L47 13 L40 17.5 Z\" fill=\"#F472B6\"/><ellipse cx=\"32\" cy=\"28\" rx=\"16.5\" ry=\"13.5\" fill=\"#A5B4FC\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><rect x=\"19\" y=\"21.5\" width=\"26\" height=\"10\" rx=\"5\" fill=\"#0F172A\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><circle cx=\"26.5\" cy=\"26.5\" r=\"2.8\" fill=\"#38BDF8\"/><circle cx=\"37.5\" cy=\"26.5\" r=\"2.8\" fill=\"#38BDF8\"/><circle cx=\"27.3\" cy=\"25.5\" r=\"1\" fill=\"#FFFFFF\"/><circle cx=\"38.3\" cy=\"25.5\" r=\"1\" fill=\"#FFFFFF\"/><path d=\"M29.5 34.5 Q32 37 34.5 34.5\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"2\" stroke-linecap=\"round\"/></svg>",
          "enemySvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"56\" rx=\"15\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><path d=\"M20 29 A12 12 0 0 1 44 29 Z\" fill=\"#38BDF8\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><circle cx=\"28\" cy=\"23\" r=\"2.2\" fill=\"#E0F2FE\"/><ellipse cx=\"32\" cy=\"33\" rx=\"22\" ry=\"9\" fill=\"#A855F7\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><circle cx=\"21\" cy=\"33\" r=\"2.6\" fill=\"#FACC15\"/><circle cx=\"32\" cy=\"34.5\" r=\"2.6\" fill=\"#FACC15\"/><circle cx=\"43\" cy=\"33\" r=\"2.6\" fill=\"#FACC15\"/></svg>",
          "itemSvg": "<svg viewBox=\"0 0 64 64\"><rect x=\"25\" y=\"10\" width=\"14\" height=\"6\" rx=\"2\" fill=\"#94A3B8\" stroke=\"#1F2329\" stroke-width=\"2.3\"/><rect x=\"19\" y=\"16\" width=\"26\" height=\"38\" rx=\"6\" fill=\"#22C55E\" stroke=\"#1F2329\" stroke-width=\"2.6\"/><polygon points=\"34,24 25,36 32,36 30,46 39,34 32,34\" fill=\"#FEF08A\" stroke=\"#1F2329\" stroke-width=\"1.3\"/></svg>",
          "goalSvg": "<svg viewBox=\"0 0 64 64\"><path d=\"M32 6 C42 16 44 34 40 46 H24 C20 34 22 16 32 6 Z\" fill=\"#F8FAFC\" stroke=\"#1F2329\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><path d=\"M24 36 L14 48 L24 46 Z\" fill=\"#EF4444\" stroke=\"#1F2329\" stroke-width=\"2.3\" stroke-linejoin=\"round\"/><path d=\"M40 36 L50 48 L40 46 Z\" fill=\"#EF4444\" stroke=\"#1F2329\" stroke-width=\"2.3\" stroke-linejoin=\"round\"/><circle cx=\"32\" cy=\"25\" r=\"5.5\" fill=\"#38BDF8\" stroke=\"#1F2329\" stroke-width=\"2.3\"/><circle cx=\"33.5\" cy=\"23.5\" r=\"1.4\" fill=\"#FFFFFF\"/><polygon points=\"27,46 32,58 37,46\" fill=\"#F59E0B\"/></svg>",
          "bossSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"58\" rx=\"15\" ry=\"3.5\" fill=\"#111827\" opacity=\"0.18\"/><path d=\"M20 29 A12 12 0 0 1 44 29 Z\" fill=\"#BAE6FD\" stroke=\"#111827\" stroke-width=\"2.6\"/><ellipse cx=\"32\" cy=\"34\" rx=\"22\" ry=\"9\" fill=\"#94A3B8\" stroke=\"#111827\" stroke-width=\"2.8\"/><circle cx=\"20\" cy=\"35\" r=\"2.6\" fill=\"#22D3EE\"/><circle cx=\"32\" cy=\"36\" r=\"2.6\" fill=\"#22D3EE\"/><circle cx=\"44\" cy=\"35\" r=\"2.6\" fill=\"#22D3EE\"/><path d=\"M21 17 Q14 9 19 4 Q23 9 25 15 Z\" fill=\"#DC2626\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><path d=\"M43 17 Q50 9 45 4 Q41 9 39 15 Z\" fill=\"#DC2626\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><line x1=\"49\" y1=\"45\" x2=\"53\" y2=\"23\" stroke=\"#92400E\" stroke-width=\"2.8\" stroke-linecap=\"round\"/><rect x=\"45\" y=\"16\" width=\"14\" height=\"9\" rx=\"2.5\" fill=\"#64748B\" stroke=\"#111827\" stroke-width=\"2.2\"/></svg>",
          "heroLabel": "Кибер-Кот",
          "enemyLabel": "Летающая тарелка",
          "itemLabel": "Батарейка",
          "goalLabel": "Ракета",
          "visualBrief": "Космический кот в фиолетовом кибер-визоре"
        },
        "acts": [
          {
            "index": 0,
            "title": "Лунная станция",
            "introLine": "Прыгай в невесомости и сбивай тарелки бластером!",
            "archetype": "run",
            "biome": "space",
            "skyTop": "#1E1B4B",
            "skyBottom": "#312E81",
            "groundTop": "#38BDF8",
            "groundBody": "#1E293B",
            "platColor": "#818CF8",
            "worldWidth": 4625,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 500
            },
            "goal": {
              "x": 4510,
              "y": 380
            },
            "platforms": [
              {
                "id": "a0-start",
                "x": 0,
                "y": 560,
                "w": 340,
                "h": 80,
                "kind": "solid"
              },
              {
                "id": "a0-c0-ph1",
                "x": 425,
                "y": 540,
                "w": 120,
                "h": 105,
                "kind": "solid"
              },
              {
                "id": "a0-c0-ph2",
                "x": 635,
                "y": 495,
                "w": 120,
                "h": 140,
                "kind": "solid"
              },
              {
                "id": "a0-c0-ph3",
                "x": 845,
                "y": 520,
                "w": 165,
                "h": 125,
                "kind": "solid"
              },
              {
                "id": "a0-c1-g",
                "x": 1070,
                "y": 461,
                "w": 380,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c1-cr1",
                "x": 1155,
                "y": 425,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c1-cr2",
                "x": 1195,
                "y": 425,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a0-c1-cr3",
                "x": 1175,
                "y": 387,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "shield"
              },
              {
                "id": "a0-c1-top",
                "x": 1265,
                "y": 346,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c2-in",
                "x": 1510,
                "y": 389,
                "w": 140,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c2-w1",
                "x": 1725,
                "y": 347,
                "w": 58,
                "h": 155,
                "kind": "solid"
              },
              {
                "id": "a0-c2-w2",
                "x": 1868,
                "y": 301,
                "w": 62,
                "h": 185,
                "kind": "solid"
              },
              {
                "id": "a0-c2-w3",
                "x": 2015,
                "y": 343,
                "w": 58,
                "h": 160,
                "kind": "solid"
              },
              {
                "id": "a0-c2-out",
                "x": 2155,
                "y": 389,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-in",
                "x": 2400,
                "y": 481,
                "w": 175,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-bnc",
                "x": 2485,
                "y": 465,
                "w": 64,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c3-mid",
                "x": 2615,
                "y": 371,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c3-sky",
                "x": 2615,
                "y": 266,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c3-skycr",
                "x": 2674,
                "y": 230,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a0-c3-out",
                "x": 2835,
                "y": 431,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-outcr",
                "x": 2915,
                "y": 395,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c4-launch",
                "x": 3085,
                "y": 348,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-boost",
                "x": 3145,
                "y": 334,
                "w": 96,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a0-c4-land",
                "x": 3365,
                "y": 324,
                "w": 210,
                "h": 28,
                "kind": "solid"
              },
              {
                "id": "a0-c5-z1",
                "x": 3655,
                "y": 416,
                "w": 135,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c5-z2",
                "x": 3870,
                "y": 364,
                "w": 135,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c5-z3",
                "x": 4085,
                "y": 429,
                "w": 170,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-goalplat",
                "x": 4325,
                "y": 444,
                "w": 300,
                "h": 32,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a0-e0",
                "x": 4146,
                "y": 381,
                "w": 48,
                "h": 48,
                "speed": 83,
                "range": 51,
                "fly": false,
                "behavior": "shooter"
              },
              {
                "id": "a0-e1",
                "x": 903,
                "y": 472,
                "w": 48,
                "h": 48,
                "speed": 86,
                "range": 48,
                "fly": false,
                "behavior": "shooter"
              },
              {
                "id": "a0-ef2",
                "x": 446,
                "y": 435,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
                "fly": true,
                "behavior": "shooter"
              }
            ],
            "items": [
              {
                "id": "a0-i0",
                "x": 255,
                "y": 526
              },
              {
                "id": "a0-i1",
                "x": 695,
                "y": 461
              },
              {
                "id": "a0-i2",
                "x": 1260,
                "y": 427
              },
              {
                "id": "a0-i3",
                "x": 1580,
                "y": 355
              },
              {
                "id": "a0-i4",
                "x": 2443,
                "y": 447
              },
              {
                "id": "a0-i5",
                "x": 2692,
                "y": 337
              },
              {
                "id": "a0-i6",
                "x": 2881,
                "y": 397
              },
              {
                "id": "a0-i7",
                "x": 3722,
                "y": 382
              },
              {
                "id": "a0-i8",
                "x": 3937,
                "y": 330
              },
              {
                "id": "a0-i9",
                "x": 4400,
                "y": 410
              }
            ],
            "checkpoints": [
              {
                "id": "a0-cp1",
                "x": 2238,
                "y": 389
              },
              {
                "id": "a0-cp2",
                "x": 3459,
                "y": 324
              }
            ],
            "chests": [
              {
                "id": "a0-c1-ch",
                "x": 1338,
                "y": 346,
                "reward": "coins"
              },
              {
                "id": "a0-c2-ch",
                "x": 1899,
                "y": 301,
                "reward": "boost"
              }
            ],
            "twist": "low_gravity",
            "storyBubble": "Невесомость!"
          },
          {
            "index": 1,
            "title": "Пояс астероидов",
            "introLine": "Активируй космические мосты и облетай лучи пушек!",
            "archetype": "obby",
            "biome": "space",
            "skyTop": "#1E1B4B",
            "skyBottom": "#312E81",
            "groundTop": "#38BDF8",
            "groundBody": "#1E293B",
            "platColor": "#818CF8",
            "worldWidth": 4405,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 485
            },
            "goal": {
              "x": 4290,
              "y": 300
            },
            "platforms": [
              {
                "id": "a1-start",
                "x": 0,
                "y": 545,
                "w": 260,
                "h": 48,
                "kind": "solid"
              },
              {
                "id": "a1-c0-p1",
                "x": 325,
                "y": 525,
                "w": 125,
                "h": 120,
                "kind": "solid"
              },
              {
                "id": "a1-c0-p2",
                "x": 510,
                "y": 467,
                "w": 112,
                "h": 145,
                "kind": "solid"
              },
              {
                "id": "a1-c0-p3",
                "x": 682,
                "y": 413,
                "w": 120,
                "h": 170,
                "kind": "solid"
              },
              {
                "id": "a1-c0-out",
                "x": 865,
                "y": 485,
                "w": 180,
                "h": 115,
                "kind": "solid"
              },
              {
                "id": "a1-c1-bot",
                "x": 1110,
                "y": 490,
                "w": 335,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c1-step",
                "x": 1140,
                "y": 422,
                "w": 115,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c1-vault",
                "x": 1275,
                "y": 356,
                "w": 168,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c1-qb",
                "x": 1290,
                "y": 252,
                "w": 46,
                "h": 36,
                "kind": "qblock",
                "qReward": "shield"
              },
              {
                "id": "a1-c2-in",
                "x": 1505,
                "y": 419,
                "w": 135,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c2-floor",
                "x": 1650,
                "y": 437,
                "w": 195,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c2-wl",
                "x": 1685,
                "y": 163,
                "w": 46,
                "h": 200,
                "kind": "solid"
              },
              {
                "id": "a1-c2-wr",
                "x": 1847,
                "y": 211,
                "w": 46,
                "h": 200,
                "kind": "solid"
              },
              {
                "id": "a1-c2-out",
                "x": 1940,
                "y": 251,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-in",
                "x": 2185,
                "y": 400,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-bnc",
                "x": 2275,
                "y": 384,
                "w": 64,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a1-c3-sky",
                "x": 2400,
                "y": 196,
                "w": 165,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c3-skycr",
                "x": 2464,
                "y": 160,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a1-c3-out",
                "x": 2620,
                "y": 214,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-outcr",
                "x": 2700,
                "y": 178,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c4-in",
                "x": 2865,
                "y": 365,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c4-bst",
                "x": 2955,
                "y": 351,
                "w": 96,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c4-sky1",
                "x": 3237,
                "y": 293,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c4-cr1",
                "x": 3257,
                "y": 257,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c4-cr2",
                "x": 3257,
                "y": 219,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a1-c4-bst2",
                "x": 3341,
                "y": 279,
                "w": 86,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c4-sky2",
                "x": 3652,
                "y": 279,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c4-out",
                "x": 3850,
                "y": 349,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-goalplat",
                "x": 4105,
                "y": 364,
                "w": 300,
                "h": 32,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a1-ef0",
                "x": 323,
                "y": 420,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              },
              {
                "id": "a1-ef1",
                "x": 541,
                "y": 362,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              },
              {
                "id": "a1-ef2",
                "x": 727,
                "y": 308,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              }
            ],
            "items": [
              {
                "id": "a1-i0",
                "x": 195,
                "y": 511
              },
              {
                "id": "a1-i1",
                "x": 955,
                "y": 451
              },
              {
                "id": "a1-i2",
                "x": 1277,
                "y": 456
              },
              {
                "id": "a1-i3",
                "x": 1197,
                "y": 388
              },
              {
                "id": "a1-i4",
                "x": 1572,
                "y": 385
              },
              {
                "id": "a1-i5",
                "x": 1747,
                "y": 403
              },
              {
                "id": "a1-i6",
                "x": 2231,
                "y": 366
              },
              {
                "id": "a1-i7",
                "x": 2666,
                "y": 180
              },
              {
                "id": "a1-i8",
                "x": 2915,
                "y": 331
              },
              {
                "id": "a1-i9",
                "x": 3724,
                "y": 245
              },
              {
                "id": "a1-i10",
                "x": 4180,
                "y": 330
              }
            ],
            "checkpoints": [
              {
                "id": "a1-cp1",
                "x": 1980,
                "y": 251
              },
              {
                "id": "a1-cp2",
                "x": 3933,
                "y": 349
              }
            ],
            "keys": [
              {
                "id": "a1-c1-k",
                "x": 1403,
                "y": 314
              }
            ],
            "chests": [
              {
                "id": "a1-c0-ch",
                "x": 742,
                "y": 413,
                "reward": "heart"
              },
              {
                "id": "a1-c2-ch",
                "x": 2030,
                "y": 251,
                "reward": "boost"
              }
            ],
            "twist": "low_gravity",
            "storyBubble": "Орбитальный обби!"
          },
          {
            "index": 2,
            "title": "Флагман НЛО",
            "introLine": "Стреляй по Командиру НЛО, когда опустится его лазер!",
            "archetype": "boss",
            "biome": "space",
            "skyTop": "#1E1B4B",
            "skyBottom": "#312E81",
            "groundTop": "#38BDF8",
            "groundBody": "#1E293B",
            "platColor": "#818CF8",
            "worldWidth": 1120,
            "worldHeight": 480,
            "spawn": {
              "x": 70,
              "y": 360
            },
            "goal": {
              "x": 1010,
              "y": 356
            },
            "platforms": [
              {
                "id": "a2-arena",
                "x": 0,
                "y": 420,
                "w": 1120,
                "h": 60,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [],
            "items": [],
            "checkpoints": [],
            "boss": {
              "name": "Командир НЛО",
              "x": 720,
              "y": 342,
              "w": 78,
              "h": 78,
              "hp": 8,
              "pattern": "laser"
            },
            "twist": "boss_rush",
            "storyBubble": "Лазерный босс!"
          }
        ]
      }
    }
  },
  {
    "id": "sample-sticker-candy-unicorn",
    "definition": {
      "mode": "platformer",
      "subgenre": "classic",
      "title": "Единорог и Страна Пончиков",
      "summary": "Конфетный Единорог прыгает на весёлых батутах, собирает пончики и добирается до Золотого Кубка.",
      "introLine": "Единорог отправляется в Страну Пончиков за главным кубком!",
      "victoryLine": "Все пончики собраны, Золотой Кубок у Единорога!",
      "genre": "Стикер-платформер",
      "themeId": "magic-forest",
      "accentColor": "#EC4899",
      "coverArt": "catPizza",
      "controlsHint": "Стик — бег и удар вниз, A — двойной прыжок и от стен, B — действие",
      "difficulty": "easy",
      "palette": {
        "sky": "#FBCFE8",
        "ground": "#F472B6",
        "platform": "#FB7185",
        "accent": "#EC4899",
        "hazard": "#EF4444"
      },
      "hero": {
        "name": "Конфетный Единорог",
        "sprite": "unicorn",
        "color": "#F472B6",
        "speed": 80,
        "jumpForce": 160,
        "gravity": 320,
        "maxJumps": 2,
        "dashEnabled": false,
        "action": "dash",
        "hat": "none",
        "accessory": "none"
      },
      "stickerPlatformer": {
        "version": 2,
        "heroName": "Конфетный Единорог",
        "ability": "double_jump",
        "speed": 255,
        "jumpPower": 605,
        "gravity": 1240,
        "levelSeed": 8500,
        "twist": "trampoline_chaos",
        "ambient": "candy",
        "lives": 4,
        "victoryLine": "Ура! Золотой Кубок и все пончики наши!",
        "sprites": {
          "heroSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"59\" rx=\"15\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><path d=\"M18 46 Q10 42 13 33 Q17 37 19 44 Z\" fill=\"#F472B6\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"23\" y=\"40\" width=\"18\" height=\"13\" rx=\"6\" fill=\"#F472B6\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><ellipse cx=\"32\" cy=\"46\" rx=\"5.5\" ry=\"4.5\" fill=\"#FDF2F8\"/><rect x=\"23\" y=\"51\" width=\"6.5\" height=\"6\" rx=\"2.5\" fill=\"#FACC15\" stroke=\"#1F2329\" stroke-width=\"2.1\"/><rect x=\"34.5\" y=\"51\" width=\"6.5\" height=\"6\" rx=\"2.5\" fill=\"#FACC15\" stroke=\"#1F2329\" stroke-width=\"2.1\"/><path d=\"M28 16 L32 4 L36 16 Z\" fill=\"#FACC15\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M21 20 Q13 18 15 28 Q12 34 19 36\" fill=\"#F472B6\" stroke=\"#1F2329\" stroke-width=\"2.3\" stroke-linecap=\"round\"/><path d=\"M22 18 L19 10 L27 16 Z\" fill=\"#FDF2F8\" stroke=\"#1F2329\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><path d=\"M42 18 L45 10 L37 16 Z\" fill=\"#FDF2F8\" stroke=\"#1F2329\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><ellipse cx=\"32\" cy=\"28\" rx=\"15.5\" ry=\"13\" fill=\"#FFFDFD\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><ellipse cx=\"32\" cy=\"34\" rx=\"8.5\" ry=\"5\" fill=\"#FCE7F3\"/><circle cx=\"25.5\" cy=\"26\" r=\"3.2\" fill=\"#1F2329\"/><circle cx=\"38.5\" cy=\"26\" r=\"3.2\" fill=\"#1F2329\"/><circle cx=\"26.5\" cy=\"24.8\" r=\"1.2\" fill=\"#FFFFFF\"/><circle cx=\"39.5\" cy=\"24.8\" r=\"1.2\" fill=\"#FFFFFF\"/><ellipse cx=\"21.5\" cy=\"30\" rx=\"2.2\" ry=\"1.4\" fill=\"#F472B6\" opacity=\"0.65\"/><ellipse cx=\"42.5\" cy=\"30\" rx=\"2.2\" ry=\"1.4\" fill=\"#F472B6\" opacity=\"0.65\"/><path d=\"M29.5 34 Q32 36.5 34.5 34\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"2\" stroke-linecap=\"round\"/></svg>",
          "enemySvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"56\" rx=\"14\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><path d=\"M16 32 A16 16 0 0 1 48 32 V50 L41 45 L35 50 L29 45 L23 50 L16 45 Z\" fill=\"#C084FC\" stroke=\"#1F2329\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><circle cx=\"26\" cy=\"30\" r=\"3.5\" fill=\"#1F2329\"/><circle cx=\"38\" cy=\"30\" r=\"3.5\" fill=\"#1F2329\"/><circle cx=\"27\" cy=\"28.8\" r=\"1.2\" fill=\"#FFFFFF\"/><circle cx=\"39\" cy=\"28.8\" r=\"1.2\" fill=\"#FFFFFF\"/><ellipse cx=\"22\" cy=\"34.5\" rx=\"2.2\" ry=\"1.3\" fill=\"#F472B6\" opacity=\"0.6\"/><ellipse cx=\"42\" cy=\"34.5\" rx=\"2.2\" ry=\"1.3\" fill=\"#F472B6\" opacity=\"0.6\"/><ellipse cx=\"32\" cy=\"38\" rx=\"3.5\" ry=\"2.5\" fill=\"#1F2329\"/></svg>",
          "itemSvg": "<svg viewBox=\"0 0 64 64\"><circle cx=\"32\" cy=\"32\" r=\"19\" fill=\"#F59E0B\" stroke=\"#1F2329\" stroke-width=\"2.6\"/><path d=\"M14 29 Q22 20 32 20 Q42 20 50 29 Q45 36 39 33 Q32 37 25 33 Q19 36 14 29 Z\" fill=\"#F472B6\" stroke=\"#1F2329\" stroke-width=\"2\"/><circle cx=\"32\" cy=\"32\" r=\"6.5\" fill=\"#FAF9F6\" stroke=\"#1F2329\" stroke-width=\"2.3\"/></svg>",
          "goalSvg": "<svg viewBox=\"0 0 64 64\"><path d=\"M19 14 H45 V28 C45 36 39 41 32 41 C25 41 19 36 19 28 Z\" fill=\"#FACC15\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><path d=\"M19 18 H12 C12 27 16 30 19 30\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><path d=\"M45 18 H52 C52 27 48 30 45 30\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><rect x=\"28\" y=\"41\" width=\"8\" height=\"8\" fill=\"#EAB308\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"21\" y=\"49\" width=\"22\" height=\"7\" rx=\"2.5\" fill=\"#B45309\" stroke=\"#1F2329\" stroke-width=\"2.4\"/></svg>",
          "bossSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"58\" rx=\"15\" ry=\"3.5\" fill=\"#111827\" opacity=\"0.18\"/><rect x=\"21\" y=\"40\" width=\"22\" height=\"12\" rx=\"3\" fill=\"#94A3B8\" stroke=\"#111827\" stroke-width=\"2.2\"/><path d=\"M16 32 A16 16 0 0 1 48 32 V50 L41 45 L35 50 L29 45 L23 50 L16 45 Z\" fill=\"#A855F7\" stroke=\"#111827\" stroke-width=\"2.8\" stroke-linejoin=\"round\"/><ellipse cx=\"25\" cy=\"22\" rx=\"4\" ry=\"2.2\" fill=\"#FFFFFF\" opacity=\"0.26\"/><circle cx=\"26\" cy=\"27\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"38\" cy=\"27\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"27\" cy=\"27\" r=\"1.6\" fill=\"#111827\"/><circle cx=\"39\" cy=\"27\" r=\"1.6\" fill=\"#111827\"/><path d=\"M22 22 L29 25 M42 22 L35 25\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><path d=\"M27 35 Q32 32 37 35\" fill=\"none\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><path d=\"M21 17 Q14 9 19 4 Q23 9 25 15 Z\" fill=\"#DC2626\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><path d=\"M43 17 Q50 9 45 4 Q41 9 39 15 Z\" fill=\"#DC2626\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><path d=\"M46 36 L57 18 L59 20 L48 38 Z\" fill=\"#E2E8F0\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><line x1=\"43\" y1=\"33\" x2=\"51\" y2=\"39\" stroke=\"#FACC15\" stroke-width=\"3\" stroke-linecap=\"round\"/></svg>",
          "heroLabel": "Конфетный Единорог",
          "enemyLabel": "Сладкий призрак",
          "itemLabel": "Пончик",
          "goalLabel": "Золотой кубок",
          "visualBrief": "Белый конфетный единорог с радужной гривой и золотым рогом"
        },
        "acts": [
          {
            "index": 0,
            "title": "Пончиковые островки",
            "introLine": "Двойной прыжок и батуты донесут до самых вкусных пончиков!",
            "archetype": "obby",
            "biome": "candy",
            "skyTop": "#FBCFE8",
            "skyBottom": "#FFF1F2",
            "groundTop": "#F472B6",
            "groundBody": "#9D174D",
            "platColor": "#FB7185",
            "worldWidth": 4590,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 485
            },
            "goal": {
              "x": 4475,
              "y": 358
            },
            "platforms": [
              {
                "id": "a0-start",
                "x": 0,
                "y": 545,
                "w": 260,
                "h": 48,
                "kind": "solid"
              },
              {
                "id": "a0-c0-launch",
                "x": 325,
                "y": 545,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c0-boost",
                "x": 385,
                "y": 531,
                "w": 96,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a0-c0-land",
                "x": 605,
                "y": 521,
                "w": 210,
                "h": 28,
                "kind": "bounce"
              },
              {
                "id": "a0-c1-bot",
                "x": 875,
                "y": 462,
                "w": 420,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c1-bnc",
                "x": 915,
                "y": 446,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c1-mid",
                "x": 1000,
                "y": 347,
                "w": 120,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-sky",
                "x": 1140,
                "y": 252,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c2-in",
                "x": 1355,
                "y": 390,
                "w": 140,
                "h": 26,
                "kind": "bounce"
              },
              {
                "id": "a0-c2-w1",
                "x": 1570,
                "y": 348,
                "w": 58,
                "h": 155,
                "kind": "solid"
              },
              {
                "id": "a0-c2-w2",
                "x": 1713,
                "y": 302,
                "w": 62,
                "h": 185,
                "kind": "solid"
              },
              {
                "id": "a0-c2-w3",
                "x": 1860,
                "y": 344,
                "w": 58,
                "h": 160,
                "kind": "solid"
              },
              {
                "id": "a0-c2-out",
                "x": 2000,
                "y": 390,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-in",
                "x": 2245,
                "y": 343,
                "w": 135,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-bnc",
                "x": 2300,
                "y": 327,
                "w": 60,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c3-perch",
                "x": 2405,
                "y": 235,
                "w": 135,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c3-deck",
                "x": 2430,
                "y": 343,
                "w": 390,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-cr1",
                "x": 2550,
                "y": 307,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c3-cr2",
                "x": 2590,
                "y": 307,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a0-c3-cr3",
                "x": 2570,
                "y": 269,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "shield"
              },
              {
                "id": "a0-c3-bst",
                "x": 2660,
                "y": 329,
                "w": 84,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a0-c4-in",
                "x": 2880,
                "y": 355,
                "w": 205,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-bst",
                "x": 2900,
                "y": 341,
                "w": 84,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a0-c4-bnc",
                "x": 3010,
                "y": 339,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c4-sky",
                "x": 3155,
                "y": 223,
                "w": 180,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c4-low",
                "x": 3145,
                "y": 377,
                "w": 155,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-out",
                "x": 3385,
                "y": 310,
                "w": 175,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c5-s1",
                "x": 3620,
                "y": 412,
                "w": 165,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a0-c5-sb",
                "x": 3660,
                "y": 398,
                "w": 86,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a0-c5-s2",
                "x": 3845,
                "y": 382,
                "w": 145,
                "h": 22,
                "kind": "bounce"
              },
              {
                "id": "a0-c5-s3",
                "x": 4050,
                "y": 407,
                "w": 170,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-goalplat",
                "x": 4290,
                "y": 422,
                "w": 300,
                "h": 32,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a0-e0",
                "x": 3221,
                "y": 175,
                "w": 48,
                "h": 48,
                "speed": 65,
                "range": 56,
                "fly": false,
                "behavior": "hop"
              },
              {
                "id": "a0-e1",
                "x": 3198,
                "y": 329,
                "w": 48,
                "h": 48,
                "speed": 68,
                "range": 43,
                "fly": false,
                "behavior": "hop"
              }
            ],
            "items": [
              {
                "id": "a0-i0",
                "x": 195,
                "y": 511
              },
              {
                "id": "a0-i1",
                "x": 1085,
                "y": 428
              },
              {
                "id": "a0-i2",
                "x": 1060,
                "y": 313
              },
              {
                "id": "a0-i3",
                "x": 2472,
                "y": 201
              },
              {
                "id": "a0-i4",
                "x": 4135,
                "y": 373
              },
              {
                "id": "a0-i5",
                "x": 4365,
                "y": 388
              }
            ],
            "checkpoints": [
              {
                "id": "a0-cp1",
                "x": 2083,
                "y": 390
              },
              {
                "id": "a0-cp2",
                "x": 3463,
                "y": 310
              }
            ],
            "chests": [
              {
                "id": "a0-c1-ch",
                "x": 1217,
                "y": 252,
                "reward": "heart"
              },
              {
                "id": "a0-c2-ch",
                "x": 1744,
                "y": 302,
                "reward": "boost"
              }
            ],
            "twist": "trampoline_chaos",
            "storyBubble": "Сладкий старт!"
          },
          {
            "index": 1,
            "title": "Карамельная дорожка",
            "introLine": "Прыгай с батута на батут и ломай сладкие блоки!",
            "archetype": "run",
            "biome": "candy",
            "skyTop": "#FBCFE8",
            "skyBottom": "#FFF1F2",
            "groundTop": "#F472B6",
            "groundBody": "#9D174D",
            "platColor": "#FB7185",
            "worldWidth": 5445,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 500
            },
            "goal": {
              "x": 5330,
              "y": 300
            },
            "platforms": [
              {
                "id": "a1-start",
                "x": 0,
                "y": 560,
                "w": 340,
                "h": 80,
                "kind": "solid"
              },
              {
                "id": "a1-c0-launch",
                "x": 400,
                "y": 550,
                "w": 135,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c0-lbnc",
                "x": 440,
                "y": 534,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a1-c0-s1",
                "x": 585,
                "y": 400,
                "w": 145,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a1-c0-s2",
                "x": 770,
                "y": 470,
                "w": 145,
                "h": 24,
                "kind": "bounce"
              },
              {
                "id": "a1-c0-s3",
                "x": 955,
                "y": 545,
                "w": 225,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c0-bst",
                "x": 980,
                "y": 531,
                "w": 84,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c0-bnc",
                "x": 1100,
                "y": 529,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a1-c0-out",
                "x": 1230,
                "y": 430,
                "w": 175,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c1-in",
                "x": 1470,
                "y": 525,
                "w": 185,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a1-c1-bridge",
                "x": 1660,
                "y": 525,
                "w": 540,
                "h": 22,
                "kind": "bridge",
                "triggerId": "a1-c1-br"
              },
              {
                "id": "a1-c1-out",
                "x": 2205,
                "y": 525,
                "w": 185,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a1-c1-top",
                "x": 2230,
                "y": 437,
                "w": 135,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c2-in",
                "x": 2450,
                "y": 453,
                "w": 135,
                "h": 26,
                "kind": "bounce"
              },
              {
                "id": "a1-c2-floor",
                "x": 2595,
                "y": 471,
                "w": 195,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c2-wl",
                "x": 2630,
                "y": 197,
                "w": 46,
                "h": 200,
                "kind": "solid"
              },
              {
                "id": "a1-c2-wr",
                "x": 2792,
                "y": 245,
                "w": 46,
                "h": 200,
                "kind": "solid"
              },
              {
                "id": "a1-c2-out",
                "x": 2885,
                "y": 285,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-in",
                "x": 3130,
                "y": 340,
                "w": 140,
                "h": 24,
                "kind": "bounce"
              },
              {
                "id": "a1-c3-cr1",
                "x": 3280,
                "y": 340,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c3-cr2",
                "x": 3322,
                "y": 340,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a1-c3-wall",
                "x": 3368,
                "y": 168,
                "w": 46,
                "h": 200,
                "kind": "solid"
              },
              {
                "id": "a1-c3-pit",
                "x": 3275,
                "y": 495,
                "w": 335,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-bnc",
                "x": 3532,
                "y": 479,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a1-c3-out",
                "x": 3665,
                "y": 407,
                "w": 180,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c4-in",
                "x": 3905,
                "y": 365,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c4-bst",
                "x": 3995,
                "y": 351,
                "w": 96,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c4-sky1",
                "x": 4277,
                "y": 293,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c4-cr1",
                "x": 4297,
                "y": 257,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c4-cr2",
                "x": 4297,
                "y": 219,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a1-c4-bst2",
                "x": 4381,
                "y": 279,
                "w": 86,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c4-sky2",
                "x": 4692,
                "y": 279,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c4-out",
                "x": 4890,
                "y": 349,
                "w": 185,
                "h": 26,
                "kind": "bounce"
              },
              {
                "id": "a1-goalplat",
                "x": 5145,
                "y": 364,
                "w": 300,
                "h": 32,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a1-e0",
                "x": 1293,
                "y": 382,
                "w": 48,
                "h": 48,
                "speed": 70,
                "range": 53,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a1-e1",
                "x": 2668,
                "y": 423,
                "w": 48,
                "h": 48,
                "speed": 62,
                "range": 63,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a1-ef2",
                "x": 471,
                "y": 445,
                "w": 48,
                "h": 48,
                "speed": 60,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              }
            ],
            "items": [
              {
                "id": "a1-i0",
                "x": 255,
                "y": 526
              },
              {
                "id": "a1-i1",
                "x": 657,
                "y": 366
              },
              {
                "id": "a1-i2",
                "x": 1608,
                "y": 491
              },
              {
                "id": "a1-i3",
                "x": 3442,
                "y": 461
              },
              {
                "id": "a1-i4",
                "x": 3955,
                "y": 331
              },
              {
                "id": "a1-i5",
                "x": 4764,
                "y": 245
              },
              {
                "id": "a1-i6",
                "x": 5220,
                "y": 330
              }
            ],
            "checkpoints": [
              {
                "id": "a1-cp1",
                "x": 2288,
                "y": 525
              },
              {
                "id": "a1-cp2",
                "x": 3746,
                "y": 407
              }
            ],
            "switches": [
              {
                "id": "a1-c1-sw",
                "x": 1530,
                "y": 525,
                "targetId": "a1-c1-br"
              }
            ],
            "chests": [
              {
                "id": "a1-c1-ch",
                "x": 2297,
                "y": 437,
                "reward": "shield"
              },
              {
                "id": "a1-c2-ch",
                "x": 2975,
                "y": 285,
                "reward": "shield"
              }
            ],
            "twist": "trampoline_chaos",
            "storyBubble": "Выше на батутах!"
          },
          {
            "index": 2,
            "title": "Торт-Башня",
            "introLine": "Найди ключ от верхних ворот и забери Золотой Кубок!",
            "archetype": "tower",
            "biome": "candy",
            "skyTop": "#FBCFE8",
            "skyBottom": "#FFF1F2",
            "groundTop": "#F472B6",
            "groundBody": "#9D174D",
            "platColor": "#FB7185",
            "worldWidth": 1120,
            "worldHeight": 2035,
            "spawn": {
              "x": 985,
              "y": 1895
            },
            "goal": {
              "x": 668,
              "y": 116
            },
            "platforms": [
              {
                "id": "a2-base",
                "x": 0,
                "y": 1955,
                "w": 1120,
                "h": 80,
                "kind": "solid"
              },
              {
                "id": "a2-t0",
                "x": 815,
                "y": 1843,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-t1",
                "x": 568,
                "y": 1731,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-t2",
                "x": 805,
                "y": 1619,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-t3",
                "x": 558,
                "y": 1507,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-t4",
                "x": 278,
                "y": 1321,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-t5",
                "x": 148,
                "y": 1209,
                "w": 185,
                "h": 22,
                "kind": "moving",
                "moveAxis": "x",
                "moveRange": 48,
                "moveSpeed": 62
              },
              {
                "id": "a2-t6",
                "x": 308,
                "y": 1097,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-tb6",
                "x": 370,
                "y": 1081,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a2-t7",
                "x": 568,
                "y": 852,
                "w": 185,
                "h": 22,
                "kind": "crumbling"
              },
              {
                "id": "a2-t8",
                "x": 318,
                "y": 740,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-t9",
                "x": 578,
                "y": 628,
                "w": 185,
                "h": 22,
                "kind": "moving",
                "moveAxis": "x",
                "moveRange": 48,
                "moveSpeed": 62
              },
              {
                "id": "a2-t10",
                "x": 308,
                "y": 516,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-t11",
                "x": 643,
                "y": 404,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-tbst11",
                "x": 694,
                "y": 390,
                "w": 84,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a2-t12",
                "x": 248,
                "y": 292,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-tbc0",
                "x": 889,
                "y": 1827,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a2-tbc1",
                "x": 630,
                "y": 1715,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a2-tbc10",
                "x": 370,
                "y": 500,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a2-twm0",
                "x": 566,
                "y": 1273,
                "w": 44,
                "h": 188,
                "kind": "solid"
              },
              {
                "id": "a2-twm1",
                "x": 700,
                "y": 1273,
                "w": 44,
                "h": 188,
                "kind": "solid"
              },
              {
                "id": "a2-top",
                "x": 478,
                "y": 180,
                "w": 340,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a2-tw1",
                "x": 328,
                "y": 1719,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-tqb1",
                "x": 378,
                "y": 1617,
                "w": 46,
                "h": 36,
                "kind": "qblock",
                "qReward": "shield"
              },
              {
                "id": "a2-twall0",
                "x": 198,
                "y": 613,
                "w": 44,
                "h": 175,
                "kind": "solid"
              },
              {
                "id": "a2-twall1",
                "x": 188,
                "y": 379,
                "w": 44,
                "h": 185,
                "kind": "solid"
              },
              {
                "id": "a2-tcr1",
                "x": 833,
                "y": 1583,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a2-tcr2",
                "x": 873,
                "y": 1583,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a2-ef0",
                "x": 860,
                "y": 1738,
                "w": 48,
                "h": 48,
                "speed": 60,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              },
              {
                "id": "a2-ef1",
                "x": 675,
                "y": 1626,
                "w": 48,
                "h": 48,
                "speed": 60,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              }
            ],
            "items": [
              {
                "id": "a2-i0",
                "x": 560,
                "y": 1921
              }
            ],
            "checkpoints": [
              {
                "id": "a2-tcp1",
                "x": 361,
                "y": 1321
              },
              {
                "id": "a2-tcp2",
                "x": 337,
                "y": 516
              }
            ],
            "updrafts": [
              {
                "id": "a2-tup1",
                "x": 28,
                "y": 404,
                "w": 76,
                "h": 360,
                "power": 1520
              }
            ],
            "keys": [
              {
                "id": "a2-tk1",
                "x": 411,
                "y": 698
              }
            ],
            "twist": "trampoline_chaos",
            "storyBubble": "Кубок наверху!"
          }
        ]
      }
    }
  },
  {
    "id": "sample-sticker-pirate-fox",
    "definition": {
      "mode": "platformer",
      "subgenre": "classic",
      "title": "Лис-Пират: Золотой Флаг",
      "summary": "Лис-Пират спасается от поднимающейся лавы, пробивается мимо пушек и побеждает Главного Голема.",
      "introLine": "Капитан Лис выходит на горячий берег за сокровищами!",
      "victoryLine": "Сокровища острова найдены, флаг капитана поднят!",
      "genre": "Стикер-платформер",
      "themeId": "pirates",
      "accentColor": "#F59E0B",
      "coverArt": "tower",
      "controlsHint": "Стик — бег и удар вниз, A — двойной прыжок и от стен, B — действие",
      "difficulty": "normal",
      "palette": {
        "sky": "#FDE68A",
        "ground": "#F59E0B",
        "platform": "#D97706",
        "accent": "#F59E0B",
        "hazard": "#EF4444"
      },
      "hero": {
        "name": "Лис-Пират",
        "sprite": "pirate",
        "color": "#F97316",
        "speed": 80,
        "jumpForce": 160,
        "gravity": 320,
        "maxJumps": 1,
        "dashEnabled": true,
        "action": "dash",
        "hat": "none",
        "accessory": "none"
      },
      "stickerPlatformer": {
        "version": 2,
        "heroName": "Лис-Пират",
        "ability": "dash",
        "speed": 265,
        "jumpPower": 562,
        "gravity": 1280,
        "levelSeed": 9600,
        "twist": "floor_is_lava",
        "ambient": "volcano",
        "lives": 3,
        "victoryLine": "Сокровища острова найдены, флаг капитана поднят!",
        "sprites": {
          "heroSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"59\" rx=\"16\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><path d=\"M16 47 C7 45 5 35 12 31 C16 29 20 35 19 44 Z\" fill=\"#F97316\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M10 34 C12 31 15 32 16 36 C12 38 9 37 10 34 Z\" fill=\"#FFF7ED\"/><rect x=\"23\" y=\"40\" width=\"18\" height=\"13\" rx=\"6\" fill=\"#DC2626\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><path d=\"M27 41 V52 M37 41 V52\" stroke=\"#1E293B\" stroke-width=\"2.5\"/><circle cx=\"20\" cy=\"45\" r=\"3.4\" fill=\"#F97316\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><circle cx=\"44\" cy=\"45\" r=\"3.4\" fill=\"#F97316\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"23\" y=\"51\" width=\"7\" height=\"6.5\" rx=\"3\" fill=\"#475569\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"34\" y=\"51\" width=\"7\" height=\"6.5\" rx=\"3\" fill=\"#475569\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><path d=\"M18 25 L14 10 L27 18 Z\" fill=\"#FB923C\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M46 25 L50 10 L37 18 Z\" fill=\"#FB923C\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M18 22 L16.5 14 L24 18 Z\" fill=\"#FED7AA\"/><path d=\"M46 22 L47.5 14 L40 18 Z\" fill=\"#FED7AA\"/><ellipse cx=\"32\" cy=\"28\" rx=\"16.5\" ry=\"13.5\" fill=\"#F97316\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><path d=\"M17 30 Q24 27 32 33 Q40 27 47 30 Q45 41 32 41.5 Q19 41 17 30 Z\" fill=\"#FFF7ED\"/><line x1=\"17\" y1=\"22\" x2=\"47\" y2=\"26\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"21\" y=\"23\" width=\"8.5\" height=\"7\" rx=\"3.5\" fill=\"#1E293B\" stroke=\"#1F2329\" stroke-width=\"2\"/><circle cx=\"38.5\" cy=\"27.5\" r=\"3.8\" fill=\"#1F2329\"/><circle cx=\"39.8\" cy=\"26.2\" r=\"1.4\" fill=\"#FFFFFF\"/><circle cx=\"37.5\" cy=\"29\" r=\"0.7\" fill=\"#FFFFFF\"/><ellipse cx=\"32\" cy=\"33\" rx=\"2.5\" ry=\"1.8\" fill=\"#1F2329\"/><path d=\"M29 36.2 Q32 38.5 35 36.2\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"2\" stroke-linecap=\"round\"/><path d=\"M15 18 Q32 9 49 18 L45 11 Q32 14 19 11 Z\" fill=\"#1E293B\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><circle cx=\"32\" cy=\"13.5\" r=\"2.2\" fill=\"#FACC15\"/></svg>",
          "enemySvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"56\" rx=\"16\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><polygon points=\"16,18 32,10 48,18 52,38 42,50 22,50 12,38\" fill=\"#57534E\" stroke=\"#1F2329\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><rect x=\"20\" y=\"24\" width=\"8\" height=\"6\" rx=\"2\" fill=\"#FB923C\" stroke=\"#1F2329\" stroke-width=\"1.6\"/><rect x=\"36\" y=\"24\" width=\"8\" height=\"6\" rx=\"2\" fill=\"#FB923C\" stroke=\"#1F2329\" stroke-width=\"1.6\"/><circle cx=\"24\" cy=\"27\" r=\"1.4\" fill=\"#FEF08A\"/><circle cx=\"40\" cy=\"27\" r=\"1.4\" fill=\"#FEF08A\"/><path d=\"M24 38 L32 34 L40 38\" fill=\"none\" stroke=\"#F97316\" stroke-width=\"3\" stroke-linecap=\"round\"/></svg>",
          "itemSvg": "<svg viewBox=\"0 0 64 64\"><circle cx=\"32\" cy=\"32\" r=\"19\" fill=\"#FACC15\" stroke=\"#1F2329\" stroke-width=\"2.6\"/><circle cx=\"32\" cy=\"32\" r=\"12.5\" fill=\"#FEF08A\" stroke=\"#CA8A04\" stroke-width=\"2\"/><rect x=\"29.5\" y=\"24\" width=\"5\" height=\"16\" rx=\"2\" fill=\"#CA8A04\"/></svg>",
          "goalSvg": "<svg viewBox=\"0 0 64 64\"><rect x=\"16\" y=\"10\" width=\"5\" height=\"46\" rx=\"2\" fill=\"#1E293B\" stroke=\"#1F2329\" stroke-width=\"2.1\"/><path d=\"M21 12 L52 20 L21 32 Z\" fill=\"#10B981\" stroke=\"#1F2329\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><ellipse cx=\"18.5\" cy=\"56\" rx=\"8\" ry=\"3\" fill=\"#64748B\" stroke=\"#1F2329\" stroke-width=\"2\"/></svg>",
          "bossSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"58\" rx=\"15\" ry=\"3.5\" fill=\"#111827\" opacity=\"0.18\"/><rect x=\"21\" y=\"40\" width=\"22\" height=\"12\" rx=\"3\" fill=\"#94A3B8\" stroke=\"#111827\" stroke-width=\"2.2\"/><path d=\"M13 42 Q14 17 32 17 Q50 17 51 42 Q51 50 32 50 Q13 50 13 42 Z\" fill=\"#F472B6\" stroke=\"#111827\" stroke-width=\"2.8\"/><ellipse cx=\"25\" cy=\"24\" rx=\"5\" ry=\"2.5\" fill=\"#FFFFFF\" opacity=\"0.55\"/><circle cx=\"26\" cy=\"32\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"38\" cy=\"32\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"27\" cy=\"32\" r=\"1.6\" fill=\"#111827\"/><circle cx=\"39\" cy=\"32\" r=\"1.6\" fill=\"#111827\"/><path d=\"M22 27 L29 30 M42 27 L35 30\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><path d=\"M27 40 Q32 37 37 40\" fill=\"none\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><path d=\"M21 17 Q14 9 19 4 Q23 9 25 15 Z\" fill=\"#DC2626\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><path d=\"M43 17 Q50 9 45 4 Q41 9 39 15 Z\" fill=\"#DC2626\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><line x1=\"51\" y1=\"46\" x2=\"51\" y2=\"18\" stroke=\"#FACC15\" stroke-width=\"2.8\" stroke-linecap=\"round\"/><path d=\"M46 21 V15 M51 20 V13 M56 21 V15 M46 21 H56\" fill=\"none\" stroke=\"#FACC15\" stroke-width=\"2.4\" stroke-linecap=\"round\"/></svg>",
          "heroLabel": "Лис-Пират",
          "enemyLabel": "Каменный голем",
          "itemLabel": "Дублон",
          "goalLabel": "Флаг победы",
          "visualBrief": "Рыжий лис в пиратской треуголке с повязкой на глаз"
        },
        "acts": [
          {
            "index": 0,
            "title": "Песчаный берег",
            "introLine": "Рывком пробивайся к дублонам и не попадись под пушки!",
            "archetype": "run",
            "biome": "desert",
            "skyTop": "#FDE68A",
            "skyBottom": "#FFFBEB",
            "groundTop": "#F59E0B",
            "groundBody": "#92400E",
            "platColor": "#D97706",
            "worldWidth": 4560,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 500
            },
            "goal": {
              "x": 4445,
              "y": 281
            },
            "platforms": [
              {
                "id": "a0-start",
                "x": 0,
                "y": 560,
                "w": 340,
                "h": 80,
                "kind": "solid"
              },
              {
                "id": "a0-c0-launch",
                "x": 405,
                "y": 536,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c0-boost",
                "x": 465,
                "y": 522,
                "w": 96,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a0-c0-land",
                "x": 685,
                "y": 512,
                "w": 210,
                "h": 28,
                "kind": "solid"
              },
              {
                "id": "a0-c1-in",
                "x": 955,
                "y": 466,
                "w": 145,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c1-step",
                "x": 1207,
                "y": 341,
                "w": 150,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-pk",
                "x": 1465,
                "y": 271,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-out",
                "x": 1675,
                "y": 371,
                "w": 170,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c2-in",
                "x": 1905,
                "y": 384,
                "w": 140,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c2-w1",
                "x": 2120,
                "y": 342,
                "w": 58,
                "h": 155,
                "kind": "solid"
              },
              {
                "id": "a0-c2-w2",
                "x": 2263,
                "y": 296,
                "w": 62,
                "h": 185,
                "kind": "solid"
              },
              {
                "id": "a0-c2-w3",
                "x": 2410,
                "y": 338,
                "w": 58,
                "h": 160,
                "kind": "solid"
              },
              {
                "id": "a0-c2-out",
                "x": 2550,
                "y": 384,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-in",
                "x": 2795,
                "y": 390,
                "w": 150,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a0-c3-pit",
                "x": 2953,
                "y": 515,
                "w": 325,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-cr1",
                "x": 3005,
                "y": 479,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c3-cr2",
                "x": 3045,
                "y": 479,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a0-c3-cr3",
                "x": 3085,
                "y": 479,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c3-cr4",
                "x": 3045,
                "y": 441,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "shield"
              },
              {
                "id": "a0-c3-bnc",
                "x": 3197,
                "y": 499,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c3-out",
                "x": 3330,
                "y": 427,
                "w": 180,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-in",
                "x": 3570,
                "y": 380,
                "w": 175,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-bnc",
                "x": 3655,
                "y": 364,
                "w": 64,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c4-mid",
                "x": 3785,
                "y": 270,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c4-sky",
                "x": 3785,
                "y": 165,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c4-out",
                "x": 4005,
                "y": 330,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-outcr",
                "x": 4085,
                "y": 294,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-goalplat",
                "x": 4260,
                "y": 345,
                "w": 300,
                "h": 32,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a0-e0",
                "x": 1736,
                "y": 323,
                "w": 48,
                "h": 48,
                "speed": 88,
                "range": 51,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a0-e1",
                "x": 3838,
                "y": 222,
                "w": 48,
                "h": 48,
                "speed": 79,
                "range": 43,
                "fly": false,
                "behavior": "shooter"
              },
              {
                "id": "a0-e2",
                "x": 1518,
                "y": 223,
                "w": 48,
                "h": 48,
                "speed": 83,
                "range": 43,
                "fly": false,
                "behavior": "patrol"
              }
            ],
            "items": [
              {
                "id": "a0-i0",
                "x": 255,
                "y": 526
              },
              {
                "id": "a0-i1",
                "x": 790,
                "y": 478
              },
              {
                "id": "a0-i2",
                "x": 1027,
                "y": 432
              },
              {
                "id": "a0-i3",
                "x": 1282,
                "y": 307
              },
              {
                "id": "a0-i4",
                "x": 1975,
                "y": 350
              },
              {
                "id": "a0-i5",
                "x": 2870,
                "y": 356
              },
              {
                "id": "a0-i6",
                "x": 3154,
                "y": 481
              },
              {
                "id": "a0-i7",
                "x": 3613,
                "y": 346
              },
              {
                "id": "a0-i8",
                "x": 4051,
                "y": 296
              },
              {
                "id": "a0-i9",
                "x": 4335,
                "y": 311
              }
            ],
            "checkpoints": [
              {
                "id": "a0-cp1",
                "x": 2633,
                "y": 384
              },
              {
                "id": "a0-cp2",
                "x": 3411,
                "y": 427
              }
            ],
            "updrafts": [
              {
                "id": "a0-c1-up1",
                "x": 1115,
                "y": 329,
                "w": 74,
                "h": 197,
                "power": 1540
              },
              {
                "id": "a0-c1-up2",
                "x": 1373,
                "y": 257,
                "w": 74,
                "h": 158,
                "power": 1520
              }
            ],
            "chests": [
              {
                "id": "a0-c2-ch",
                "x": 2294,
                "y": 296,
                "reward": "shield"
              },
              {
                "id": "a0-c4-ch",
                "x": 3862,
                "y": 165,
                "reward": "heart"
              }
            ],
            "twist": "classic",
            "storyBubble": "Вперёд за кладом!"
          },
          {
            "index": 1,
            "title": "Вулкан Капитана",
            "introLine": "Лава поднимается снизу — хватай ключ и беги наверх!",
            "archetype": "tower",
            "biome": "desert",
            "skyTop": "#FDE68A",
            "skyBottom": "#FFFBEB",
            "groundTop": "#F59E0B",
            "groundBody": "#92400E",
            "platColor": "#D97706",
            "worldWidth": 1120,
            "worldHeight": 1970,
            "spawn": {
              "x": 95,
              "y": 1830
            },
            "goal": {
              "x": 798,
              "y": 116
            },
            "platforms": [
              {
                "id": "a1-base",
                "x": 0,
                "y": 1890,
                "w": 1120,
                "h": 80,
                "kind": "solid"
              },
              {
                "id": "a1-t0",
                "x": 95,
                "y": 1786,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-t1",
                "x": 368,
                "y": 1682,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-t2",
                "x": 105,
                "y": 1578,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-t3",
                "x": 378,
                "y": 1474,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-t4",
                "x": 658,
                "y": 1318,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-t5",
                "x": 788,
                "y": 1214,
                "w": 185,
                "h": 22,
                "kind": "moving",
                "moveAxis": "x",
                "moveRange": 48,
                "moveSpeed": 62
              },
              {
                "id": "a1-t6",
                "x": 628,
                "y": 1110,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-tb6",
                "x": 690,
                "y": 1094,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a1-t7",
                "x": 368,
                "y": 908,
                "w": 185,
                "h": 22,
                "kind": "crumbling"
              },
              {
                "id": "a1-t8",
                "x": 618,
                "y": 804,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-t9",
                "x": 358,
                "y": 700,
                "w": 185,
                "h": 22,
                "kind": "moving",
                "moveAxis": "x",
                "moveRange": 48,
                "moveSpeed": 62
              },
              {
                "id": "a1-t10",
                "x": 628,
                "y": 596,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-t11",
                "x": 293,
                "y": 492,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-tbst11",
                "x": 344,
                "y": 478,
                "w": 84,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-t12",
                "x": 688,
                "y": 388,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-t13",
                "x": 378,
                "y": 284,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-twm0",
                "x": 377,
                "y": 1270,
                "w": 44,
                "h": 158,
                "kind": "solid"
              },
              {
                "id": "a1-twm1",
                "x": 511,
                "y": 1270,
                "w": 44,
                "h": 158,
                "kind": "solid"
              },
              {
                "id": "a1-top",
                "x": 608,
                "y": 180,
                "w": 340,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-tw1",
                "x": 648,
                "y": 1670,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-tqb1",
                "x": 698,
                "y": 1568,
                "w": 46,
                "h": 36,
                "kind": "qblock",
                "qReward": "shield"
              },
              {
                "id": "a1-twall0",
                "x": 879,
                "y": 677,
                "w": 44,
                "h": 175,
                "kind": "solid"
              },
              {
                "id": "a1-twall1",
                "x": 889,
                "y": 459,
                "w": 44,
                "h": 185,
                "kind": "solid"
              },
              {
                "id": "a1-tcr1",
                "x": 133,
                "y": 1542,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-tcr2",
                "x": 173,
                "y": 1542,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a1-e0",
                "x": 436,
                "y": 1634,
                "w": 48,
                "h": 48,
                "speed": 83,
                "range": 58,
                "fly": false,
                "behavior": "shooter"
              },
              {
                "id": "a1-e1",
                "x": 446,
                "y": 236,
                "w": 48,
                "h": 48,
                "speed": 83,
                "range": 58,
                "fly": false,
                "behavior": "hop"
              },
              {
                "id": "a1-ef2",
                "x": 190,
                "y": 1473,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
                "fly": true,
                "behavior": "shooter"
              }
            ],
            "items": [
              {
                "id": "a1-i0",
                "x": 560,
                "y": 1856
              },
              {
                "id": "a1-i1",
                "x": 200,
                "y": 1752
              },
              {
                "id": "a1-i2",
                "x": 470,
                "y": 1440
              },
              {
                "id": "a1-i3",
                "x": 460,
                "y": 874
              },
              {
                "id": "a1-i4",
                "x": 693,
                "y": 146
              }
            ],
            "checkpoints": [
              {
                "id": "a1-tcp1",
                "x": 741,
                "y": 1318
              },
              {
                "id": "a1-tcp2",
                "x": 711,
                "y": 596
              }
            ],
            "updrafts": [
              {
                "id": "a1-tup1",
                "x": 1016,
                "y": 388,
                "w": 76,
                "h": 352,
                "power": 1520
              }
            ],
            "keys": [
              {
                "id": "a1-tk1",
                "x": 711,
                "y": 762
              }
            ],
            "traps": [
              {
                "id": "a1-ttr1",
                "kind": "pendulum",
                "x": 781,
                "y": 286,
                "length": 74,
                "swingAngle": 0.65,
                "period": 3.2,
                "phase": 0.5
              }
            ],
            "twist": "floor_is_lava",
            "storyBubble": "Лава поднимается!",
            "lavaSpeed": 21
          },
          {
            "index": 2,
            "title": "Пещера Голема",
            "introLine": "Уворачивайся от тарана Главного Голема и бей сверху!",
            "archetype": "boss",
            "biome": "castle",
            "skyTop": "#CBD5E1",
            "skyBottom": "#F1F5F9",
            "groundTop": "#64748B",
            "groundBody": "#334155",
            "platColor": "#94A3B8",
            "worldWidth": 1120,
            "worldHeight": 480,
            "spawn": {
              "x": 70,
              "y": 360
            },
            "goal": {
              "x": 1010,
              "y": 356
            },
            "platforms": [
              {
                "id": "a2-arena",
                "x": 0,
                "y": 420,
                "w": 1120,
                "h": 60,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [],
            "items": [],
            "checkpoints": [],
            "boss": {
              "name": "Главный Голем",
              "x": 720,
              "y": 342,
              "w": 78,
              "h": 78,
              "hp": 8,
              "pattern": "charge"
            },
            "twist": "boss_rush",
            "storyBubble": "Берегись тарана!"
          }
        ]
      }
    }
  }
];

export const SAMPLE_GAMES: GameDefinition[] = SAMPLE_GAME_ENTRIES.map(
  (entry) => entry.definition
);
