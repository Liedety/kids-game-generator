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
      "summary": "Акула в синих кроссовках прыгает по облакам, обходит крабов-дронов и побеждает Мега-Краба.",
      "introLine": "Акула шнурует кроссовки и выпрыгивает на небесный мост!",
      "victoryLine": "Ура! Акула дошла до портала и собрала все золотые звёзды!",
      "genre": "Стикер-платформер",
      "themeId": "space",
      "accentColor": "#FF5A36",
      "coverArt": "tower",
      "controlsHint": "Стик — бег и удар вниз, A — двойной прыжок и от стен, B — звёздный рывок",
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
        "levelSeed": 1000,
        "twist": "boss_rush",
        "ambient": "ocean",
        "lives": 3,
        "victoryLine": "Супер-Акула покорила небо и победила Мега-Краба!",
        "sprites": {
          "heroSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"59\" rx=\"16\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><path d=\"M26 16 L32 6 L37 16 Z\" fill=\"#38BDF8\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M12 34 L5 24 L15 28 L8 40 Z\" fill=\"#0284C7\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><ellipse cx=\"34\" cy=\"30\" rx=\"19\" ry=\"14\" fill=\"#38BDF8\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><path d=\"M18 33 Q34 44 51 33 Q47 42 34 43.5 Q21 42 18 33 Z\" fill=\"#F8FAFC\"/><path d=\"M37 33.5 L40.5 36.5 L44 33 L47.5 36.5 L51 33\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"41.5\" cy=\"24\" r=\"4.5\" fill=\"#FFFFFF\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><circle cx=\"42.5\" cy=\"24\" r=\"2.4\" fill=\"#1F2329\"/><circle cx=\"43.3\" cy=\"23\" r=\"0.9\" fill=\"#FFFFFF\"/><rect x=\"21\" y=\"43\" width=\"12\" height=\"10\" rx=\"4\" fill=\"#2563EB\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><rect x=\"20\" y=\"50\" width=\"14\" height=\"4\" rx=\"2\" fill=\"#FFFFFF\" stroke=\"#1F2329\" stroke-width=\"2\"/><rect x=\"35\" y=\"43\" width=\"12\" height=\"10\" rx=\"4\" fill=\"#2563EB\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><rect x=\"34\" y=\"50\" width=\"14\" height=\"4\" rx=\"2\" fill=\"#FFFFFF\" stroke=\"#1F2329\" stroke-width=\"2\"/></svg>",
          "enemySvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"56\" rx=\"15\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><path d=\"M16 24 Q9 13 20 13 Q23 20 20 25 Z\" fill=\"#F43F5E\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><path d=\"M48 24 Q55 13 44 13 Q41 20 44 25 Z\" fill=\"#F43F5E\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><rect x=\"15\" y=\"21\" width=\"34\" height=\"24\" rx=\"12\" fill=\"#FB7185\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><rect x=\"20\" y=\"28\" width=\"24\" height=\"10\" rx=\"5\" fill=\"#1E293B\" stroke=\"#1F2329\" stroke-width=\"1.8\"/><circle cx=\"26.5\" cy=\"33\" r=\"2.6\" fill=\"#FACC15\"/><circle cx=\"37.5\" cy=\"33\" r=\"2.6\" fill=\"#FACC15\"/><circle cx=\"27.3\" cy=\"32.2\" r=\"0.9\" fill=\"#FFFFFF\"/><circle cx=\"38.3\" cy=\"32.2\" r=\"0.9\" fill=\"#FFFFFF\"/><path d=\"M20 45 L16 53 M28 45 L27 53 M36 45 L37 53 M44 45 L48 53\" stroke=\"#1F2329\" stroke-width=\"2.6\" stroke-linecap=\"round\"/></svg>",
          "itemSvg": "<svg viewBox=\"0 0 64 64\"><circle cx=\"32\" cy=\"32\" r=\"20\" fill=\"#FACC15\" stroke=\"#1F2329\" stroke-width=\"2.6\"/><circle cx=\"32\" cy=\"32\" r=\"13.5\" fill=\"#FEF08A\" stroke=\"#CA8A04\" stroke-width=\"2\"/><path d=\"M32 20 L35.2 27.6 L43.5 28 L37 33.2 L39.2 41 L32 36.4 L24.8 41 L27 33.2 L20.5 28 L28.8 27.6 Z\" fill=\"#F97316\" stroke=\"#1F2329\" stroke-width=\"1.5\" stroke-linejoin=\"round\"/></svg>",
          "goalSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"34\" rx=\"18\" ry=\"24\" fill=\"#A855F7\" stroke=\"#1F2329\" stroke-width=\"2.6\"/><ellipse cx=\"32\" cy=\"34\" rx=\"11\" ry=\"17\" fill=\"#38BDF8\" stroke=\"#FFFFFF\" stroke-width=\"2.4\"/><circle cx=\"32\" cy=\"34\" r=\"5\" fill=\"#FEF08A\"/></svg>",
          "bossSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"58\" rx=\"15\" ry=\"3.5\" fill=\"#111827\" opacity=\"0.18\"/><rect x=\"21\" y=\"40\" width=\"22\" height=\"12\" rx=\"3\" fill=\"#94A3B8\" stroke=\"#111827\" stroke-width=\"2.2\"/><rect x=\"17\" y=\"15\" width=\"30\" height=\"23\" rx=\"6\" fill=\"#F43F5E\" stroke=\"#111827\" stroke-width=\"2.8\"/><rect x=\"21\" y=\"38\" width=\"22\" height=\"14\" rx=\"5\" fill=\"#1E293B\" stroke=\"#111827\" stroke-width=\"2.6\"/><circle cx=\"32\" cy=\"45\" r=\"3\" fill=\"#22D3EE\" stroke=\"#111827\" stroke-width=\"1.6\"/><circle cx=\"26\" cy=\"26\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"38\" cy=\"26\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"27\" cy=\"26\" r=\"1.6\" fill=\"#111827\"/><circle cx=\"39\" cy=\"26\" r=\"1.6\" fill=\"#111827\"/><path d=\"M22 21 L29 24 M42 21 L35 24\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><path d=\"M27 34 Q32 31 37 34\" fill=\"none\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><polygon points=\"21,15 24,5 32,11 40,5 43,15\" fill=\"#FACC15\" stroke=\"#111827\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><line x1=\"49\" y1=\"45\" x2=\"53\" y2=\"23\" stroke=\"#92400E\" stroke-width=\"2.8\" stroke-linecap=\"round\"/><rect x=\"45\" y=\"16\" width=\"14\" height=\"9\" rx=\"2.5\" fill=\"#64748B\" stroke=\"#111827\" stroke-width=\"2.2\"/></svg>",
          "heroLabel": "Акула в кроссовках",
          "enemyLabel": "Краб-дрон",
          "itemLabel": "Золотая звезда",
          "goalLabel": "Небесный портал",
          "visualBrief": "Голубая акула в синих кроссовках на белой подошве"
        },
        "acts": [
          {
            "index": 0,
            "title": "Небесный мост",
            "introLine": "Разбегись по радужным мосткам и перепрыгни крабов!",
            "archetype": "run",
            "biome": "sky",
            "skyTop": "#7DD3FC",
            "skyBottom": "#E0F2FE",
            "groundTop": "#22C55E",
            "groundBody": "#B45309",
            "platColor": "#F59E0B",
            "worldWidth": 4560,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 500
            },
            "goal": {
              "x": 4445,
              "y": 302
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
                "id": "a0-c0-z1",
                "x": 420,
                "y": 524,
                "w": 135,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c0-z2",
                "x": 635,
                "y": 472,
                "w": 135,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c0-z3",
                "x": 850,
                "y": 535,
                "w": 170,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c1-in",
                "x": 1080,
                "y": 463,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c1-bst",
                "x": 1145,
                "y": 449,
                "w": 88,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a0-c1-sky1",
                "x": 1365,
                "y": 367,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-cr1",
                "x": 1442,
                "y": 331,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c1-cr2",
                "x": 1442,
                "y": 293,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a0-c1-sky2",
                "x": 1635,
                "y": 351,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-low1",
                "x": 1345,
                "y": 475,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-low2",
                "x": 1565,
                "y": 469,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-out",
                "x": 1785,
                "y": 463,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c2-p1",
                "x": 2035,
                "y": 391,
                "w": 125,
                "h": 120,
                "kind": "solid"
              },
              {
                "id": "a0-c2-p2",
                "x": 2220,
                "y": 333,
                "w": 112,
                "h": 145,
                "kind": "solid"
              },
              {
                "id": "a0-c2-p3",
                "x": 2392,
                "y": 279,
                "w": 120,
                "h": 170,
                "kind": "solid"
              },
              {
                "id": "a0-c2-out",
                "x": 2575,
                "y": 351,
                "w": 180,
                "h": 115,
                "kind": "solid"
              },
              {
                "id": "a0-c3-in",
                "x": 2815,
                "y": 390,
                "w": 150,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a0-c3-pit",
                "x": 2973,
                "y": 515,
                "w": 325,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-cr1",
                "x": 3025,
                "y": 479,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c3-cr2",
                "x": 3065,
                "y": 479,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a0-c3-cr3",
                "x": 3105,
                "y": 479,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c3-cr4",
                "x": 3065,
                "y": 441,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "shield"
              },
              {
                "id": "a0-c3-bnc",
                "x": 3217,
                "y": 499,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c3-out",
                "x": 3350,
                "y": 427,
                "w": 180,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-s1",
                "x": 3590,
                "y": 356,
                "w": 165,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a0-c4-sb",
                "x": 3630,
                "y": 342,
                "w": 86,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a0-c4-s2",
                "x": 3815,
                "y": 326,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c4-s3",
                "x": 4020,
                "y": 351,
                "w": 170,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-goalplat",
                "x": 4260,
                "y": 366,
                "w": 300,
                "h": 32,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a0-e0",
                "x": 2641,
                "y": 303,
                "w": 48,
                "h": 48,
                "speed": 84,
                "range": 56,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a0-e1",
                "x": 2866,
                "y": 342,
                "w": 48,
                "h": 48,
                "speed": 87,
                "range": 41,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a0-e2",
                "x": 4081,
                "y": 303,
                "w": 48,
                "h": 48,
                "speed": 81,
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
                "x": 487,
                "y": 490
              },
              {
                "id": "a0-i2",
                "x": 702,
                "y": 438
              },
              {
                "id": "a0-i3",
                "x": 935,
                "y": 501
              },
              {
                "id": "a0-i4",
                "x": 1411,
                "y": 333
              },
              {
                "id": "a0-i5",
                "x": 1417,
                "y": 441
              },
              {
                "id": "a0-i6",
                "x": 1637,
                "y": 435
              },
              {
                "id": "a0-i7",
                "x": 2097,
                "y": 357
              },
              {
                "id": "a0-i8",
                "x": 2276,
                "y": 299
              },
              {
                "id": "a0-i9",
                "x": 3174,
                "y": 481
              },
              {
                "id": "a0-i10",
                "x": 3887,
                "y": 292
              },
              {
                "id": "a0-i11",
                "x": 4335,
                "y": 332
              }
            ],
            "checkpoints": [
              {
                "id": "a0-cp1",
                "x": 1868,
                "y": 463
              },
              {
                "id": "a0-cp2",
                "x": 3431,
                "y": 427
              }
            ],
            "chests": [
              {
                "id": "a0-c1-ch",
                "x": 1708,
                "y": 351,
                "reward": "shield"
              },
              {
                "id": "a0-c2-ch",
                "x": 2452,
                "y": 279,
                "reward": "heart"
              }
            ],
            "twist": "classic",
            "storyBubble": "Вперёд на мост!"
          },
          {
            "index": 1,
            "title": "Облачное обби",
            "introLine": "Отталкивайся от стен, круши ящики и доберись до портала!",
            "archetype": "obby",
            "biome": "underwater",
            "skyTop": "#0EA5E9",
            "skyBottom": "#BAE6FD",
            "groundTop": "#14B8A6",
            "groundBody": "#0F766E",
            "platColor": "#06B6D4",
            "worldWidth": 5225,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 485
            },
            "goal": {
              "x": 5110,
              "y": 216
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
                "x": 345,
                "y": 491,
                "w": 140,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c0-p2",
                "x": 570,
                "y": 433,
                "w": 165,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a1-c1-bot",
                "x": 800,
                "y": 418,
                "w": 335,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c1-step",
                "x": 830,
                "y": 350,
                "w": 115,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c1-vault",
                "x": 965,
                "y": 284,
                "w": 168,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c1-qb",
                "x": 980,
                "y": 180,
                "w": 46,
                "h": 36,
                "kind": "qblock",
                "qReward": "shield"
              },
              {
                "id": "a1-c2-in",
                "x": 1195,
                "y": 525,
                "w": 135,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c2-w1",
                "x": 1380,
                "y": 487,
                "w": 52,
                "h": 165,
                "kind": "solid"
              },
              {
                "id": "a1-c2-floor",
                "x": 1437,
                "y": 560,
                "w": 108,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a1-c2-w2",
                "x": 1550,
                "y": 327,
                "w": 54,
                "h": 200,
                "kind": "solid"
              },
              {
                "id": "a1-c2-w3",
                "x": 1680,
                "y": 390,
                "w": 54,
                "h": 170,
                "kind": "solid"
              },
              {
                "id": "a1-c2-out",
                "x": 1810,
                "y": 450,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-in",
                "x": 2055,
                "y": 406,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-bnc",
                "x": 2145,
                "y": 390,
                "w": 64,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a1-c3-sky",
                "x": 2270,
                "y": 202,
                "w": 165,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c3-out",
                "x": 2490,
                "y": 220,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-outcr",
                "x": 2570,
                "y": 184,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c4-in",
                "x": 2735,
                "y": 365,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c4-bst",
                "x": 2825,
                "y": 351,
                "w": 96,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c4-sky1",
                "x": 3107,
                "y": 293,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c4-cr1",
                "x": 3127,
                "y": 257,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c4-cr2",
                "x": 3127,
                "y": 219,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a1-c4-bst2",
                "x": 3211,
                "y": 279,
                "w": 86,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c4-sky2",
                "x": 3522,
                "y": 279,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c4-out",
                "x": 3720,
                "y": 349,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c5-in",
                "x": 3965,
                "y": 360,
                "w": 145,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c5-mid",
                "x": 4217,
                "y": 235,
                "w": 150,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c5-pk",
                "x": 4475,
                "y": 165,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c5-out",
                "x": 4685,
                "y": 265,
                "w": 170,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-goalplat",
                "x": 4925,
                "y": 280,
                "w": 300,
                "h": 32,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a1-ef0",
                "x": 379,
                "y": 386,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              },
              {
                "id": "a1-ef1",
                "x": 586,
                "y": 328,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              },
              {
                "id": "a1-ef2",
                "x": 1042,
                "y": 179,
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
                "x": 967,
                "y": 384
              },
              {
                "id": "a1-i2",
                "x": 887,
                "y": 316
              },
              {
                "id": "a1-i3",
                "x": 1262,
                "y": 491
              },
              {
                "id": "a1-i4",
                "x": 1491,
                "y": 526
              },
              {
                "id": "a1-i5",
                "x": 2101,
                "y": 372
              },
              {
                "id": "a1-i6",
                "x": 2785,
                "y": 331
              },
              {
                "id": "a1-i7",
                "x": 3594,
                "y": 245
              },
              {
                "id": "a1-i8",
                "x": 4037,
                "y": 326
              },
              {
                "id": "a1-i9",
                "x": 4292,
                "y": 201
              },
              {
                "id": "a1-i10",
                "x": 4552,
                "y": 131
              },
              {
                "id": "a1-i11",
                "x": 4770,
                "y": 231
              }
            ],
            "checkpoints": [
              {
                "id": "a1-cp1",
                "x": 1893,
                "y": 450
              },
              {
                "id": "a1-cp2",
                "x": 3803,
                "y": 349
              }
            ],
            "updrafts": [
              {
                "id": "a1-c5-up1",
                "x": 4125,
                "y": 223,
                "w": 74,
                "h": 197,
                "power": 1540
              },
              {
                "id": "a1-c5-up2",
                "x": 4383,
                "y": 151,
                "w": 74,
                "h": 158,
                "power": 1520
              }
            ],
            "keys": [
              {
                "id": "a1-c1-k",
                "x": 1093,
                "y": 242
              }
            ],
            "chests": [
              {
                "id": "a1-c2-ch",
                "x": 1577,
                "y": 327,
                "reward": "boost"
              },
              {
                "id": "a1-c3-ch",
                "x": 2352,
                "y": 202,
                "reward": "heart"
              }
            ],
            "twist": "classic",
            "storyBubble": "Паркур к порталу!"
          },
          {
            "index": 2,
            "title": "Арена Мега-Краба",
            "introLine": "Бей Мега-Краба сверху ударом вниз и уходи от лучей!",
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
              },
              {
                "id": "a2-bl",
                "x": 120,
                "y": 310,
                "w": 160,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-bm",
                "x": 420,
                "y": 214,
                "w": 180,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-br",
                "x": 705,
                "y": 310,
                "w": 160,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-bb1",
                "x": 310,
                "y": 404,
                "w": 58,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a2-bb2",
                "x": 642,
                "y": 404,
                "w": 58,
                "h": 16,
                "kind": "bounce"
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
            "storyBubble": "Держись, Мега-Краб!"
          }
        ]
      }
    }
  },
  {
    "id": "sample-sticker-capybara-ninja",
    "definition": {
      "mode": "platformer",
      "subgenre": "runner",
      "title": "Капибара-Ниндзя и Мандарины",
      "summary": "Быстрая капибара с повязкой ниндзя мчится по бамбуковому лесу и крышам города.",
      "introLine": "Капибара поправляет алую повязку и отправляется за мандаринами!",
      "victoryLine": "Все мандарины собраны! Капибара отдыхает у ворот храма!",
      "genre": "Стикер-платформер",
      "themeId": "magic-forest",
      "accentColor": "#00A896",
      "coverArt": "catPizza",
      "controlsHint": "Стик — бег и удар вниз, A — двойной прыжок и от стен, B — быстрый рывок",
      "difficulty": "normal",
      "palette": {
        "sky": "#FDE68A",
        "ground": "#10B981",
        "platform": "#14B8A6",
        "accent": "#00A896",
        "hazard": "#EF4444"
      },
      "hero": {
        "name": "Капибара-Ниндзя",
        "sprite": "capybara",
        "color": "#D97706",
        "speed": 85,
        "jumpForce": 158,
        "gravity": 320,
        "maxJumps": 1,
        "dashEnabled": true,
        "action": "dash",
        "hat": "none",
        "accessory": "scarf"
      },
      "stickerPlatformer": {
        "version": 2,
        "heroName": "Капибара-Ниндзя",
        "ability": "dash",
        "speed": 265,
        "jumpPower": 562,
        "gravity": 1280,
        "levelSeed": 1100,
        "twist": "boss_rush",
        "ambient": "adventure",
        "lives": 3,
        "victoryLine": "Капибара-Ниндзя прошла все испытания и собрала урожай!",
        "sprites": {
          "heroSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"59\" rx=\"15\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><rect x=\"22\" y=\"41\" width=\"20\" height=\"12\" rx=\"6\" fill=\"#B45309\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><rect x=\"22\" y=\"42\" width=\"20\" height=\"4\" fill=\"#EF4444\" stroke=\"#1F2329\" stroke-width=\"1.8\"/><circle cx=\"19\" cy=\"46\" r=\"3.2\" fill=\"#D97706\" stroke=\"#1F2329\" stroke-width=\"2.1\"/><circle cx=\"45\" cy=\"46\" r=\"3.2\" fill=\"#D97706\" stroke=\"#1F2329\" stroke-width=\"2.1\"/><rect x=\"23\" y=\"52\" width=\"6.5\" height=\"6\" rx=\"2.8\" fill=\"#78350F\" stroke=\"#1F2329\" stroke-width=\"2.1\"/><rect x=\"34.5\" y=\"52\" width=\"6.5\" height=\"6\" rx=\"2.8\" fill=\"#78350F\" stroke=\"#1F2329\" stroke-width=\"2.1\"/><circle cx=\"21\" cy=\"19\" r=\"4.6\" fill=\"#B45309\" stroke=\"#1F2329\" stroke-width=\"2.3\"/><circle cx=\"43\" cy=\"19\" r=\"4.6\" fill=\"#B45309\" stroke=\"#1F2329\" stroke-width=\"2.3\"/><ellipse cx=\"32\" cy=\"29\" rx=\"17\" ry=\"13.5\" fill=\"#D97706\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><ellipse cx=\"38\" cy=\"34\" rx=\"9\" ry=\"6.5\" fill=\"#B45309\" stroke=\"#1F2329\" stroke-width=\"2\"/><ellipse cx=\"42\" cy=\"32.5\" rx=\"2.6\" ry=\"1.8\" fill=\"#1F2329\"/><path d=\"M16 21 Q32 23 48 21 V26 Q32 28 16 26 Z\" fill=\"#EF4444\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><path d=\"M16 23 L7 18 L9 25 Z\" fill=\"#EF4444\" stroke=\"#1F2329\" stroke-width=\"2\" stroke-linejoin=\"round\"/><circle cx=\"27.5\" cy=\"28\" r=\"2.9\" fill=\"#1F2329\"/><circle cx=\"28.4\" cy=\"27\" r=\"1\" fill=\"#FFFFFF\"/><circle cx=\"38.5\" cy=\"28\" r=\"2.9\" fill=\"#1F2329\"/><circle cx=\"39.4\" cy=\"27\" r=\"1\" fill=\"#FFFFFF\"/><circle cx=\"32\" cy=\"14\" r=\"5\" fill=\"#FB923C\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><path d=\"M32 9 L35 6.5\" stroke=\"#16A34A\" stroke-width=\"2.4\" stroke-linecap=\"round\"/></svg>",
          "enemySvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"56\" rx=\"14\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><ellipse cx=\"24\" cy=\"17\" rx=\"9\" ry=\"5.5\" fill=\"#E0F2FE\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><ellipse cx=\"40\" cy=\"17\" rx=\"9\" ry=\"5.5\" fill=\"#E0F2FE\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><ellipse cx=\"32\" cy=\"34\" rx=\"17\" ry=\"13\" fill=\"#FACC15\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><path d=\"M24 22 V46 M33 21 V47\" stroke=\"#1F2329\" stroke-width=\"3.4\"/><circle cx=\"41.5\" cy=\"31\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#1F2329\" stroke-width=\"1.8\"/><circle cx=\"42\" cy=\"31\" r=\"1.6\" fill=\"#EF4444\"/><path d=\"M15 34 L9 37 L15 39 Z\" fill=\"#1F2329\"/></svg>",
          "itemSvg": "<svg viewBox=\"0 0 64 64\"><circle cx=\"32\" cy=\"35\" r=\"18\" fill=\"#F97316\" stroke=\"#1F2329\" stroke-width=\"2.6\"/><ellipse cx=\"25\" cy=\"28\" rx=\"4.5\" ry=\"2.5\" fill=\"#FFEDD5\"/><path d=\"M32 17 Q38 10 44 14 Q38 20 32 17 Z\" fill=\"#22C55E\" stroke=\"#1F2329\" stroke-width=\"2.2\"/></svg>",
          "goalSvg": "<svg viewBox=\"0 0 64 64\"><rect x=\"14\" y=\"16\" width=\"8\" height=\"42\" rx=\"3\" fill=\"#DC2626\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><rect x=\"42\" y=\"16\" width=\"8\" height=\"42\" rx=\"3\" fill=\"#DC2626\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><path d=\"M8 18 L56 18 L50 10 L14 10 Z\" fill=\"#EF4444\" stroke=\"#1F2329\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><rect x=\"22\" y=\"28\" width=\"20\" height=\"30\" fill=\"#FDE047\" opacity=\"0.45\"/></svg>",
          "bossSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"58\" rx=\"15\" ry=\"3.5\" fill=\"#111827\" opacity=\"0.18\"/><path d=\"M17 28 Q5 18 9 35 Q13 40 19 36 Z\" fill=\"#E0F2FE\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><path d=\"M47 28 Q59 18 55 35 Q51 40 45 36 Z\" fill=\"#E0F2FE\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><polygon points=\"10,32 17,28 17,36\" fill=\"#111827\"/><ellipse cx=\"34\" cy=\"32\" rx=\"18\" ry=\"14\" fill=\"#FACC15\" stroke=\"#111827\" stroke-width=\"2.8\"/><rect x=\"27\" y=\"19\" width=\"5\" height=\"26\" fill=\"#1E293B\"/><rect x=\"37\" y=\"20\" width=\"5\" height=\"24\" fill=\"#1E293B\"/><ellipse cx=\"34\" cy=\"32\" rx=\"18\" ry=\"14\" fill=\"none\" stroke=\"#111827\" stroke-width=\"2.8\"/><circle cx=\"26\" cy=\"29\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"38\" cy=\"29\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"27\" cy=\"29\" r=\"1.6\" fill=\"#111827\"/><circle cx=\"39\" cy=\"29\" r=\"1.6\" fill=\"#111827\"/><path d=\"M22 24 L29 27 M42 24 L35 27\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><path d=\"M27 37 Q32 34 37 37\" fill=\"none\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><polygon points=\"21,15 24,5 32,11 40,5 43,15\" fill=\"#FACC15\" stroke=\"#111827\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><line x1=\"51\" y1=\"46\" x2=\"51\" y2=\"18\" stroke=\"#FACC15\" stroke-width=\"2.8\" stroke-linecap=\"round\"/><path d=\"M46 21 V15 M51 20 V13 M56 21 V15 M46 21 H56\" fill=\"none\" stroke=\"#FACC15\" stroke-width=\"2.4\" stroke-linecap=\"round\"/></svg>",
          "heroLabel": "Капибара-Ниндзя",
          "enemyLabel": "Оса-бот",
          "itemLabel": "Мандарин",
          "goalLabel": "Ворота храма",
          "visualBrief": "Спокойная капибара с красной повязкой ниндзя и мандарином на голове"
        },
        "acts": [
          {
            "index": 0,
            "title": "Бамбуковая тропа",
            "introLine": "Используй рывок B, чтобы проскочить мимо ос-ботов!",
            "archetype": "run",
            "biome": "forest",
            "skyTop": "#BAE6FD",
            "skyBottom": "#ECFDF5",
            "groundTop": "#10B981",
            "groundBody": "#78350F",
            "platColor": "#14B8A6",
            "worldWidth": 4335,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 500
            },
            "goal": {
              "x": 4220,
              "y": 372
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
                "id": "a0-c0-z1",
                "x": 420,
                "y": 488,
                "w": 135,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c0-z2",
                "x": 635,
                "y": 436,
                "w": 135,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c0-z3",
                "x": 850,
                "y": 501,
                "w": 170,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c1-bot",
                "x": 1085,
                "y": 427,
                "w": 335,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c1-step",
                "x": 1115,
                "y": 359,
                "w": 115,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-vault",
                "x": 1250,
                "y": 293,
                "w": 168,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-qb",
                "x": 1265,
                "y": 189,
                "w": 46,
                "h": 36,
                "kind": "qblock",
                "qReward": "shield"
              },
              {
                "id": "a0-c2-in",
                "x": 1480,
                "y": 355,
                "w": 140,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c2-w1",
                "x": 1695,
                "y": 313,
                "w": 58,
                "h": 155,
                "kind": "solid"
              },
              {
                "id": "a0-c2-w2",
                "x": 1838,
                "y": 267,
                "w": 62,
                "h": 185,
                "kind": "solid"
              },
              {
                "id": "a0-c2-w3",
                "x": 1985,
                "y": 309,
                "w": 58,
                "h": 160,
                "kind": "solid"
              },
              {
                "id": "a0-c2-out",
                "x": 2125,
                "y": 355,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-in",
                "x": 2370,
                "y": 390,
                "w": 150,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a0-c3-pit",
                "x": 2528,
                "y": 515,
                "w": 325,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-cr1",
                "x": 2580,
                "y": 479,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c3-cr2",
                "x": 2620,
                "y": 479,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a0-c3-cr3",
                "x": 2660,
                "y": 479,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c3-cr4",
                "x": 2620,
                "y": 441,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "shield"
              },
              {
                "id": "a0-c3-bnc",
                "x": 2772,
                "y": 499,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c3-out",
                "x": 2905,
                "y": 427,
                "w": 180,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-s1",
                "x": 3145,
                "y": 391,
                "w": 145,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a0-c4-s2",
                "x": 3330,
                "y": 461,
                "w": 145,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a0-c4-s3",
                "x": 3515,
                "y": 536,
                "w": 225,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-bst",
                "x": 3540,
                "y": 522,
                "w": 84,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a0-c4-bnc",
                "x": 3660,
                "y": 520,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c4-out",
                "x": 3790,
                "y": 421,
                "w": 175,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-goalplat",
                "x": 4035,
                "y": 436,
                "w": 300,
                "h": 32,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a0-e0",
                "x": 1310,
                "y": 245,
                "w": 48,
                "h": 48,
                "speed": 87,
                "range": 50,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a0-e1",
                "x": 911,
                "y": 453,
                "w": 48,
                "h": 48,
                "speed": 88,
                "range": 51,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a0-e2",
                "x": 2971,
                "y": 379,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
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
                "x": 487,
                "y": 454
              },
              {
                "id": "a0-i2",
                "x": 702,
                "y": 402
              },
              {
                "id": "a0-i3",
                "x": 1252,
                "y": 393
              },
              {
                "id": "a0-i4",
                "x": 1172,
                "y": 325
              },
              {
                "id": "a0-i5",
                "x": 1550,
                "y": 321
              },
              {
                "id": "a0-i6",
                "x": 2445,
                "y": 356
              },
              {
                "id": "a0-i7",
                "x": 2729,
                "y": 481
              },
              {
                "id": "a0-i8",
                "x": 3217,
                "y": 357
              },
              {
                "id": "a0-i9",
                "x": 3402,
                "y": 427
              },
              {
                "id": "a0-i10",
                "x": 4110,
                "y": 402
              }
            ],
            "checkpoints": [
              {
                "id": "a0-cp1",
                "x": 2208,
                "y": 355
              },
              {
                "id": "a0-cp2",
                "x": 3868,
                "y": 421
              }
            ],
            "chests": [
              {
                "id": "a0-c2-ch",
                "x": 1869,
                "y": 267,
                "reward": "boost"
              }
            ],
            "twist": "classic",
            "storyBubble": "Рывок ниндзя!"
          },
          {
            "index": 1,
            "title": "Башня мастеров",
            "introLine": "Заберись на вершину по стенам и батутам!",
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
                "y": 1304,
                "w": 44,
                "h": 124,
                "kind": "solid"
              },
              {
                "id": "a1-twm1",
                "x": 511,
                "y": 1304,
                "w": 44,
                "h": 124,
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
                "speed": 88,
                "range": 58,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a1-e1",
                "x": 446,
                "y": 236,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 58,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a1-ef2",
                "x": 207,
                "y": 1681,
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
              },
              {
                "id": "a1-i1",
                "x": 262,
                "y": 1544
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
            "twist": "classic",
            "storyBubble": "Вверх по стенам!"
          },
          {
            "index": 2,
            "title": "Крыша Королевы Ос",
            "introLine": "Уходи от бомб Королевы Ос и атакуй при перегреве!",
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
              },
              {
                "id": "a2-bl",
                "x": 120,
                "y": 310,
                "w": 160,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-bm",
                "x": 420,
                "y": 214,
                "w": 180,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-br",
                "x": 705,
                "y": 310,
                "w": 160,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-bb1",
                "x": 310,
                "y": 404,
                "w": 58,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a2-bb2",
                "x": 642,
                "y": 404,
                "w": 58,
                "h": 16,
                "kind": "bounce"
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
            "storyBubble": "Пора в атаку!"
          }
        ]
      }
    }
  },
  {
    "id": "sample-sticker-block-crafter",
    "definition": {
      "mode": "platformer",
      "subgenre": "obby",
      "title": "Блок-Крафтер: Алмазная Башня",
      "summary": "Блочный герой в алмазном шлеме штурмует замковые башни и спасает сундук сокровищ.",
      "introLine": "Крафтер надевает алмазный шлем и входит в каменную крепость!",
      "victoryLine": "Сундук открыт! Алмазный шлем сияет ярче всех!",
      "genre": "Стикер-платформер",
      "themeId": "pirates",
      "accentColor": "#2563EB",
      "coverArt": "castle",
      "controlsHint": "Стик — бег и удар вниз, A — двойной прыжок и от стен, B — звёздный рывок",
      "difficulty": "normal",
      "palette": {
        "sky": "#93C5FD",
        "ground": "#22C55E",
        "platform": "#64748B",
        "accent": "#2563EB",
        "hazard": "#EF4444"
      },
      "hero": {
        "name": "Блочный Крафтер",
        "sprite": "knight",
        "color": "#22D3EE",
        "speed": 78,
        "jumpForce": 162,
        "gravity": 320,
        "maxJumps": 2,
        "dashEnabled": false,
        "action": "dash",
        "hat": "helmet",
        "accessory": "backpack"
      },
      "stickerPlatformer": {
        "version": 2,
        "heroName": "Блочный Крафтер",
        "ability": "double_jump",
        "speed": 265,
        "jumpPower": 562,
        "gravity": 1280,
        "levelSeed": 1200,
        "twist": "ice_slip",
        "ambient": "adventure",
        "lives": 3,
        "victoryLine": "Сундук с алмазами спасён! Победа за Крафтером!",
        "sprites": {
          "heroSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"59\" rx=\"15\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><rect x=\"21\" y=\"36\" width=\"22\" height=\"15\" rx=\"3\" fill=\"#0EA5E9\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><rect x=\"14\" y=\"37\" width=\"6.5\" height=\"12\" rx=\"2.5\" fill=\"#FDBA74\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"43.5\" y=\"37\" width=\"6.5\" height=\"12\" rx=\"2.5\" fill=\"#FDBA74\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"22\" y=\"50\" width=\"8.5\" height=\"8\" rx=\"2\" fill=\"#2563EB\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"33.5\" y=\"50\" width=\"8.5\" height=\"8\" rx=\"2\" fill=\"#2563EB\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"17\" y=\"11\" width=\"30\" height=\"25\" rx=\"5\" fill=\"#FDBA74\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><path d=\"M16 19 V12 Q16 8 20 8 H44 Q48 8 48 12 V19 H39 V14 H25 V19 Z\" fill=\"#22D3EE\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><rect x=\"22\" y=\"22\" width=\"6\" height=\"6\" rx=\"1.5\" fill=\"#FFFFFF\" stroke=\"#1F2329\" stroke-width=\"1.6\"/><rect x=\"36\" y=\"22\" width=\"6\" height=\"6\" rx=\"1.5\" fill=\"#FFFFFF\" stroke=\"#1F2329\" stroke-width=\"1.6\"/><rect x=\"24\" y=\"23.5\" width=\"3.2\" height=\"3.5\" fill=\"#0284C7\"/><rect x=\"37\" y=\"23.5\" width=\"3.2\" height=\"3.5\" fill=\"#0284C7\"/><path d=\"M28 31 Q32 34 36 31\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"2\" stroke-linecap=\"round\"/></svg>",
          "enemySvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"56\" rx=\"15\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><path d=\"M16 46 Q16 20 32 18 Q48 20 48 46 Q48 52 32 52 Q16 52 16 46 Z\" fill=\"#4ADE80\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><ellipse cx=\"24\" cy=\"27\" rx=\"4\" ry=\"2.2\" fill=\"#BBF7D0\"/><circle cx=\"26\" cy=\"33\" r=\"3.4\" fill=\"#1F2329\"/><circle cx=\"38\" cy=\"33\" r=\"3.4\" fill=\"#1F2329\"/><circle cx=\"27\" cy=\"31.8\" r=\"1.2\" fill=\"#FFFFFF\"/><circle cx=\"39\" cy=\"31.8\" r=\"1.2\" fill=\"#FFFFFF\"/><path d=\"M28 40 Q32 43 36 40\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"2.2\" stroke-linecap=\"round\"/></svg>",
          "itemSvg": "<svg viewBox=\"0 0 64 64\"><polygon points=\"32,10 52,26 32,54 12,26\" fill=\"#22D3EE\" stroke=\"#1F2329\" stroke-width=\"2.6\" stroke-linejoin=\"round\"/><polygon points=\"32,10 42,26 32,54 22,26\" fill=\"#A5F3FC\" opacity=\"0.7\"/></svg>",
          "goalSvg": "<svg viewBox=\"0 0 64 64\"><rect x=\"14\" y=\"22\" width=\"36\" height=\"30\" rx=\"5\" fill=\"#B45309\" stroke=\"#1F2329\" stroke-width=\"2.6\"/><rect x=\"14\" y=\"22\" width=\"36\" height=\"11\" rx=\"4\" fill=\"#F59E0B\" stroke=\"#1F2329\" stroke-width=\"2.6\"/><rect x=\"28\" y=\"30\" width=\"8\" height=\"9\" rx=\"2\" fill=\"#FDE047\" stroke=\"#1F2329\" stroke-width=\"2.3\"/></svg>",
          "bossSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"58\" rx=\"15\" ry=\"3.5\" fill=\"#111827\" opacity=\"0.18\"/><path d=\"M18 32 L10 52 L22 50 Z\" fill=\"#DC2626\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><path d=\"M13 42 Q14 17 32 17 Q50 17 51 42 Q51 50 32 50 Q13 50 13 42 Z\" fill=\"#22C55E\" stroke=\"#111827\" stroke-width=\"2.8\"/><ellipse cx=\"25\" cy=\"24\" rx=\"5\" ry=\"2.5\" fill=\"#FFFFFF\" opacity=\"0.55\"/><circle cx=\"26\" cy=\"32\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"38\" cy=\"32\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"27\" cy=\"32\" r=\"1.6\" fill=\"#111827\"/><circle cx=\"39\" cy=\"32\" r=\"1.6\" fill=\"#111827\"/><path d=\"M22 27 L29 30 M42 27 L35 30\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><path d=\"M27 40 Q32 37 37 40\" fill=\"none\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><polygon points=\"21,15 24,5 32,11 40,5 43,15\" fill=\"#FACC15\" stroke=\"#111827\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><line x1=\"50\" y1=\"48\" x2=\"53\" y2=\"18\" stroke=\"#78350F\" stroke-width=\"2.8\" stroke-linecap=\"round\"/><circle cx=\"53\" cy=\"15\" r=\"4.5\" fill=\"#DC2626\" stroke=\"#111827\" stroke-width=\"2\"/></svg>",
          "heroLabel": "Блочный Крафтер",
          "enemyLabel": "Блок-Слайм",
          "itemLabel": "Алмаз",
          "goalLabel": "Сундук",
          "visualBrief": "Блочный квадратный рыцарь в алмазном шлеме"
        },
        "acts": [
          {
            "index": 0,
            "title": "Каменная башня",
            "introLine": "Поднимись наверх башни, собирая сверкающие алмазы!",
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
              "x": 985,
              "y": 1576
            },
            "goal": {
              "x": 718,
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
                "x": 835,
                "y": 1532,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t1",
                "x": 708,
                "y": 1428,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t2",
                "x": 835,
                "y": 1324,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t3",
                "x": 718,
                "y": 1220,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-tb3",
                "x": 780,
                "y": 1204,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-t4",
                "x": 853,
                "y": 1116,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t5",
                "x": 863,
                "y": 1012,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t6",
                "x": 856,
                "y": 908,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t7",
                "x": 108,
                "y": 804,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t8",
                "x": 308,
                "y": 700,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t9",
                "x": 108,
                "y": 596,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t10",
                "x": 308,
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
                "x": 108,
                "y": 388,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-t12",
                "x": 298,
                "y": 284,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-top",
                "x": 528,
                "y": 180,
                "w": 340,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-tbr1",
                "x": 476,
                "y": 908,
                "w": 375,
                "h": 22,
                "kind": "bridge",
                "triggerId": "a0-tbr1"
              },
              {
                "id": "a0-tgate0",
                "x": 559,
                "y": 760,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-tgate1",
                "x": 559,
                "y": 702,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-tgate2",
                "x": 559,
                "y": 644,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-tgate3",
                "x": 559,
                "y": 586,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-tgate4",
                "x": 559,
                "y": 528,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-tgate5",
                "x": 559,
                "y": 470,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-tgate6",
                "x": 559,
                "y": 412,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-tgate7",
                "x": 559,
                "y": 354,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-tgate8",
                "x": 559,
                "y": 296,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-tgate9",
                "x": 559,
                "y": 238,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-talc1",
                "x": 311,
                "y": 908,
                "w": 160,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-twall0",
                "x": 32,
                "y": 1197,
                "w": 44,
                "h": 175,
                "kind": "solid"
              },
              {
                "id": "a0-twall1",
                "x": 32,
                "y": 355,
                "w": 44,
                "h": 185,
                "kind": "solid"
              },
              {
                "id": "a0-tcr1",
                "x": 863,
                "y": 1288,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-tcr2",
                "x": 903,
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
                "x": 376,
                "y": 652,
                "w": 48,
                "h": 48,
                "speed": 83,
                "range": 58,
                "fly": false,
                "behavior": "hop"
              },
              {
                "id": "a0-e1",
                "x": 176,
                "y": 340,
                "w": 48,
                "h": 48,
                "speed": 88,
                "range": 58,
                "fly": false,
                "behavior": "hop"
              },
              {
                "id": "a0-e2",
                "x": 176,
                "y": 756,
                "w": 48,
                "h": 48,
                "speed": 82,
                "range": 58,
                "fly": false,
                "behavior": "hop"
              }
            ],
            "items": [
              {
                "id": "a0-i0",
                "x": 560,
                "y": 1602
              }
            ],
            "checkpoints": [
              {
                "id": "a0-tcp1",
                "x": 936,
                "y": 1116
              },
              {
                "id": "a0-tcp2",
                "x": 191,
                "y": 596
              }
            ],
            "updrafts": [
              {
                "id": "a0-tup1",
                "x": 1016,
                "y": 388,
                "w": 76,
                "h": 352,
                "power": 1520
              }
            ],
            "keys": [
              {
                "id": "a0-tk1",
                "x": 401,
                "y": 658
              }
            ],
            "switches": [
              {
                "id": "a0-tsw1",
                "x": 993,
                "y": 908,
                "targetId": "a0-tbr1"
              }
            ],
            "chests": [
              {
                "id": "a0-tch1",
                "x": 391,
                "y": 908,
                "reward": "shield"
              }
            ],
            "traps": [
              {
                "id": "a0-ttr1",
                "kind": "pendulum",
                "x": 391,
                "y": 182,
                "length": 74,
                "swingAngle": 0.65,
                "period": 3.2,
                "phase": 0.5
              }
            ],
            "twist": "classic",
            "storyBubble": "К вершине башни!"
          },
          {
            "index": 1,
            "title": "Небесные блоки",
            "introLine": "Круши ящики ударом вниз и прыгай по ледяным блокам!",
            "archetype": "obby",
            "biome": "snow",
            "skyTop": "#93C5FD",
            "skyBottom": "#F0F9FF",
            "groundTop": "#E0F2FE",
            "groundBody": "#475569",
            "platColor": "#38BDF8",
            "worldWidth": 4850,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 485
            },
            "goal": {
              "x": 4735,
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
                "x": 1000,
                "y": 490,
                "w": 145,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c1-mid",
                "x": 1252,
                "y": 365,
                "w": 150,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c1-pk",
                "x": 1510,
                "y": 295,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c1-out",
                "x": 1720,
                "y": 395,
                "w": 170,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c2-in",
                "x": 1950,
                "y": 416,
                "w": 135,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c2-floor",
                "x": 2095,
                "y": 434,
                "w": 195,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c2-wl",
                "x": 2130,
                "y": 194,
                "w": 46,
                "h": 175,
                "kind": "solid"
              },
              {
                "id": "a1-c2-wr",
                "x": 2292,
                "y": 236,
                "w": 46,
                "h": 200,
                "kind": "solid"
              },
              {
                "id": "a1-c2-out",
                "x": 2385,
                "y": 248,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-in",
                "x": 2630,
                "y": 400,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-bnc",
                "x": 2720,
                "y": 384,
                "w": 64,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a1-c3-sky",
                "x": 2845,
                "y": 196,
                "w": 165,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c3-out",
                "x": 3065,
                "y": 214,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-outcr",
                "x": 3145,
                "y": 178,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c4-in",
                "x": 3310,
                "y": 365,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c4-bst",
                "x": 3400,
                "y": 351,
                "w": 96,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c4-sky1",
                "x": 3682,
                "y": 293,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c4-cr1",
                "x": 3702,
                "y": 257,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c4-cr2",
                "x": 3702,
                "y": 219,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a1-c4-bst2",
                "x": 3786,
                "y": 279,
                "w": 86,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c4-sky2",
                "x": 4097,
                "y": 279,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c4-out",
                "x": 4295,
                "y": 349,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-goalplat",
                "x": 4550,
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
                "x": 831,
                "y": 472,
                "w": 48,
                "h": 48,
                "speed": 84,
                "range": 51,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a1-e1",
                "x": 1563,
                "y": 247,
                "w": 48,
                "h": 48,
                "speed": 89,
                "range": 43,
                "fly": false,
                "behavior": "hop"
              },
              {
                "id": "a1-e2",
                "x": 1781,
                "y": 347,
                "w": 48,
                "h": 48,
                "speed": 83,
                "range": 51,
                "fly": false,
                "behavior": "patrol"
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
                "x": 407,
                "y": 487
              },
              {
                "id": "a1-i2",
                "x": 622,
                "y": 435
              },
              {
                "id": "a1-i3",
                "x": 1072,
                "y": 456
              },
              {
                "id": "a1-i4",
                "x": 1327,
                "y": 331
              },
              {
                "id": "a1-i5",
                "x": 2017,
                "y": 382
              },
              {
                "id": "a1-i6",
                "x": 2241,
                "y": 400
              },
              {
                "id": "a1-i7",
                "x": 2676,
                "y": 366
              },
              {
                "id": "a1-i8",
                "x": 3111,
                "y": 180
              },
              {
                "id": "a1-i9",
                "x": 3360,
                "y": 331
              },
              {
                "id": "a1-i10",
                "x": 4169,
                "y": 245
              },
              {
                "id": "a1-i11",
                "x": 4625,
                "y": 330
              }
            ],
            "checkpoints": [
              {
                "id": "a1-cp1",
                "x": 2425,
                "y": 248
              },
              {
                "id": "a1-cp2",
                "x": 4378,
                "y": 349
              }
            ],
            "updrafts": [
              {
                "id": "a1-c1-up1",
                "x": 1160,
                "y": 353,
                "w": 74,
                "h": 197,
                "power": 1540
              },
              {
                "id": "a1-c1-up2",
                "x": 1418,
                "y": 281,
                "w": 74,
                "h": 158,
                "power": 1520
              }
            ],
            "keys": [
              {
                "id": "a1-c1-k",
                "x": 1588,
                "y": 253
              }
            ],
            "chests": [
              {
                "id": "a1-c2-ch",
                "x": 2475,
                "y": 248,
                "reward": "shield"
              },
              {
                "id": "a1-c3-ch",
                "x": 2927,
                "y": 196,
                "reward": "boost"
              }
            ],
            "twist": "ice_slip",
            "storyBubble": "Осторожно, лёд!"
          },
          {
            "index": 2,
            "title": "Тронный зал Слайма",
            "introLine": "Уходи от залпов и прицельного луча Короля Слаймов!",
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
              },
              {
                "id": "a2-ul",
                "x": 145,
                "y": 310,
                "w": 170,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-ur",
                "x": 685,
                "y": 310,
                "w": 170,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-uc",
                "x": 430,
                "y": 214,
                "w": 160,
                "h": 22,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [],
            "items": [],
            "checkpoints": [],
            "updrafts": [
              {
                "id": "a2-u1",
                "x": 336,
                "y": 175,
                "w": 72,
                "h": 235,
                "power": 1480
              },
              {
                "id": "a2-u2",
                "x": 882,
                "y": 175,
                "w": 72,
                "h": 235,
                "power": 1480
              }
            ],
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
            "storyBubble": "Сразимся, Слайм!"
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
      "summary": "Кибер-кот в космических очках стреляет звёздными искрами и чинит ракету.",
      "introLine": "Кибер-кот запускает визор и отправляется за батарейками для ракеты!",
      "victoryLine": "Ракета заправлена! Космо-Кот летит к новым галактикам!",
      "genre": "Стикер-платформер",
      "themeId": "space",
      "accentColor": "#6366F1",
      "coverArt": "dino",
      "controlsHint": "Стик — бег и удар вниз, A — двойной прыжок и от стен, B — выстрел",
      "difficulty": "normal",
      "palette": {
        "sky": "#1E1B4B",
        "ground": "#38BDF8",
        "platform": "#818CF8",
        "accent": "#6366F1",
        "hazard": "#FB7185"
      },
      "hero": {
        "name": "Кибер-Кот",
        "sprite": "cat",
        "color": "#A5B4FC",
        "speed": 82,
        "jumpForce": 158,
        "gravity": 315,
        "maxJumps": 1,
        "dashEnabled": false,
        "action": "shoot",
        "hat": "none",
        "accessory": "glasses"
      },
      "stickerPlatformer": {
        "version": 2,
        "heroName": "Кибер-Кот",
        "ability": "shoot",
        "speed": 265,
        "jumpPower": 562,
        "gravity": 1280,
        "levelSeed": 1300,
        "twist": "low_gravity",
        "ambient": "space",
        "lives": 3,
        "victoryLine": "Все батарейки собраны, ракета готова к старту!",
        "sprites": {
          "heroSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"59\" rx=\"15\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><path d=\"M18 46 Q9 42 12 31\" fill=\"none\" stroke=\"#6366F1\" stroke-width=\"4.5\" stroke-linecap=\"round\"/><path d=\"M18 46 Q9 42 12 31\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"1.4\" stroke-linecap=\"round\" opacity=\"0.3\"/><rect x=\"23\" y=\"40\" width=\"18\" height=\"13\" rx=\"6\" fill=\"#6366F1\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><rect x=\"27\" y=\"43\" width=\"10\" height=\"6\" rx=\"2\" fill=\"#38BDF8\" stroke=\"#1F2329\" stroke-width=\"1.6\"/><circle cx=\"19.5\" cy=\"45\" r=\"3.2\" fill=\"#A5B4FC\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><circle cx=\"44.5\" cy=\"45\" r=\"3.2\" fill=\"#A5B4FC\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"23\" y=\"51\" width=\"7\" height=\"6\" rx=\"3\" fill=\"#4F46E5\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"34\" y=\"51\" width=\"7\" height=\"6\" rx=\"3\" fill=\"#4F46E5\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><path d=\"M17 24 L15 9 L27 17 Z\" fill=\"#818CF8\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M47 24 L49 9 L37 17 Z\" fill=\"#818CF8\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M18.5 21 L17 13 L24 17.5 Z\" fill=\"#F472B6\"/><path d=\"M45.5 21 L47 13 L40 17.5 Z\" fill=\"#F472B6\"/><ellipse cx=\"32\" cy=\"28\" rx=\"16.5\" ry=\"13.5\" fill=\"#A5B4FC\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><rect x=\"19\" y=\"21.5\" width=\"26\" height=\"10\" rx=\"5\" fill=\"#0F172A\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><circle cx=\"26.5\" cy=\"26.5\" r=\"2.8\" fill=\"#38BDF8\"/><circle cx=\"37.5\" cy=\"26.5\" r=\"2.8\" fill=\"#38BDF8\"/><circle cx=\"27.3\" cy=\"25.5\" r=\"1\" fill=\"#FFFFFF\"/><circle cx=\"38.3\" cy=\"25.5\" r=\"1\" fill=\"#FFFFFF\"/><path d=\"M29.5 34.5 Q32 37 34.5 34.5\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"2\" stroke-linecap=\"round\"/></svg>",
          "enemySvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"56\" rx=\"15\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><path d=\"M20 29 A12 12 0 0 1 44 29 Z\" fill=\"#38BDF8\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><circle cx=\"28\" cy=\"23\" r=\"2.2\" fill=\"#E0F2FE\"/><ellipse cx=\"32\" cy=\"33\" rx=\"22\" ry=\"9\" fill=\"#A855F7\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><circle cx=\"21\" cy=\"33\" r=\"2.6\" fill=\"#FACC15\"/><circle cx=\"32\" cy=\"34.5\" r=\"2.6\" fill=\"#FACC15\"/><circle cx=\"43\" cy=\"33\" r=\"2.6\" fill=\"#FACC15\"/></svg>",
          "itemSvg": "<svg viewBox=\"0 0 64 64\"><rect x=\"25\" y=\"10\" width=\"14\" height=\"6\" rx=\"2\" fill=\"#94A3B8\" stroke=\"#1F2329\" stroke-width=\"2.3\"/><rect x=\"19\" y=\"16\" width=\"26\" height=\"38\" rx=\"6\" fill=\"#22C55E\" stroke=\"#1F2329\" stroke-width=\"2.6\"/><polygon points=\"34,24 25,36 32,36 30,46 39,34 32,34\" fill=\"#FEF08A\" stroke=\"#1F2329\" stroke-width=\"1.3\"/></svg>",
          "goalSvg": "<svg viewBox=\"0 0 64 64\"><path d=\"M32 6 C42 16 44 34 40 46 H24 C20 34 22 16 32 6 Z\" fill=\"#F8FAFC\" stroke=\"#1F2329\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><path d=\"M24 36 L14 48 L24 46 Z\" fill=\"#EF4444\" stroke=\"#1F2329\" stroke-width=\"2.3\" stroke-linejoin=\"round\"/><path d=\"M40 36 L50 48 L40 46 Z\" fill=\"#EF4444\" stroke=\"#1F2329\" stroke-width=\"2.3\" stroke-linejoin=\"round\"/><circle cx=\"32\" cy=\"25\" r=\"5.5\" fill=\"#38BDF8\" stroke=\"#1F2329\" stroke-width=\"2.3\"/><circle cx=\"33.5\" cy=\"23.5\" r=\"1.4\" fill=\"#FFFFFF\"/><polygon points=\"27,46 32,58 37,46\" fill=\"#F59E0B\"/></svg>",
          "bossSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"58\" rx=\"15\" ry=\"3.5\" fill=\"#111827\" opacity=\"0.18\"/><path d=\"M20 29 A12 12 0 0 1 44 29 Z\" fill=\"#BAE6FD\" stroke=\"#111827\" stroke-width=\"2.6\"/><ellipse cx=\"32\" cy=\"34\" rx=\"22\" ry=\"9\" fill=\"#A855F7\" stroke=\"#111827\" stroke-width=\"2.8\"/><circle cx=\"20\" cy=\"35\" r=\"2.6\" fill=\"#FACC15\"/><circle cx=\"32\" cy=\"36\" r=\"2.6\" fill=\"#FACC15\"/><circle cx=\"44\" cy=\"35\" r=\"2.6\" fill=\"#FACC15\"/><polygon points=\"21,15 24,5 32,11 40,5 43,15\" fill=\"#FACC15\" stroke=\"#111827\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><rect x=\"44\" y=\"30\" width=\"13\" height=\"7\" rx=\"2.5\" fill=\"#DC2626\" stroke=\"#111827\" stroke-width=\"2.2\"/><circle cx=\"57\" cy=\"33.5\" r=\"2.2\" fill=\"#38BDF8\"/></svg>",
          "heroLabel": "Кибер-Кот",
          "enemyLabel": "Летающая тарелка",
          "itemLabel": "Батарейка",
          "goalLabel": "Ракета",
          "visualBrief": "Фиолетовый кот в неоновом космическом визоре"
        },
        "acts": [
          {
            "index": 0,
            "title": "Лунная база",
            "introLine": "Стреляй кнопкой B по тарелкам и собирай батарейки!",
            "archetype": "run",
            "biome": "space",
            "skyTop": "#1E1B4B",
            "skyBottom": "#312E81",
            "groundTop": "#38BDF8",
            "groundBody": "#1E293B",
            "platColor": "#818CF8",
            "worldWidth": 4420,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 500
            },
            "goal": {
              "x": 4305,
              "y": 250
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
                "y": 548,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c0-boost",
                "x": 465,
                "y": 534,
                "w": 96,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a0-c0-land",
                "x": 685,
                "y": 524,
                "w": 210,
                "h": 28,
                "kind": "solid"
              },
              {
                "id": "a0-c1-in",
                "x": 955,
                "y": 463,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c1-bst",
                "x": 1020,
                "y": 449,
                "w": 88,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a0-c1-sky1",
                "x": 1240,
                "y": 367,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-cr1",
                "x": 1317,
                "y": 331,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c1-cr2",
                "x": 1317,
                "y": 293,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a0-c1-sky2",
                "x": 1510,
                "y": 351,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-low1",
                "x": 1220,
                "y": 475,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-low2",
                "x": 1440,
                "y": 469,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-out",
                "x": 1660,
                "y": 463,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c2-p1",
                "x": 1910,
                "y": 396,
                "w": 125,
                "h": 120,
                "kind": "solid"
              },
              {
                "id": "a0-c2-p2",
                "x": 2095,
                "y": 338,
                "w": 112,
                "h": 145,
                "kind": "solid"
              },
              {
                "id": "a0-c2-p3",
                "x": 2267,
                "y": 284,
                "w": 120,
                "h": 170,
                "kind": "solid"
              },
              {
                "id": "a0-c2-out",
                "x": 2450,
                "y": 356,
                "w": 180,
                "h": 115,
                "kind": "solid"
              },
              {
                "id": "a0-c3-in",
                "x": 2690,
                "y": 462,
                "w": 175,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-bnc",
                "x": 2775,
                "y": 446,
                "w": 64,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c3-mid",
                "x": 2905,
                "y": 352,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c3-sky",
                "x": 2905,
                "y": 247,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c3-skycr",
                "x": 2964,
                "y": 211,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a0-c3-out",
                "x": 3125,
                "y": 412,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-outcr",
                "x": 3205,
                "y": 376,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c4-in",
                "x": 3370,
                "y": 344,
                "w": 205,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-bst",
                "x": 3390,
                "y": 330,
                "w": 84,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a0-c4-bnc",
                "x": 3500,
                "y": 328,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c4-sky",
                "x": 3645,
                "y": 212,
                "w": 180,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c4-low",
                "x": 3635,
                "y": 366,
                "w": 155,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-out",
                "x": 3875,
                "y": 299,
                "w": 175,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-goalplat",
                "x": 4120,
                "y": 314,
                "w": 300,
                "h": 32,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a0-e0",
                "x": 766,
                "y": 476,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 68,
                "fly": false,
                "behavior": "shooter"
              },
              {
                "id": "a0-e1",
                "x": 3711,
                "y": 164,
                "w": 48,
                "h": 48,
                "speed": 85,
                "range": 56,
                "fly": false,
                "behavior": "shooter"
              },
              {
                "id": "a0-e2",
                "x": 1728,
                "y": 415,
                "w": 48,
                "h": 48,
                "speed": 79,
                "range": 58,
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
                "x": 1286,
                "y": 333
              },
              {
                "id": "a0-i2",
                "x": 1292,
                "y": 441
              },
              {
                "id": "a0-i3",
                "x": 1512,
                "y": 435
              },
              {
                "id": "a0-i4",
                "x": 1972,
                "y": 362
              },
              {
                "id": "a0-i5",
                "x": 2151,
                "y": 304
              },
              {
                "id": "a0-i6",
                "x": 2733,
                "y": 428
              },
              {
                "id": "a0-i7",
                "x": 2982,
                "y": 318
              },
              {
                "id": "a0-i8",
                "x": 3171,
                "y": 378
              },
              {
                "id": "a0-i9",
                "x": 3712,
                "y": 332
              },
              {
                "id": "a0-i10",
                "x": 4195,
                "y": 280
              }
            ],
            "checkpoints": [
              {
                "id": "a0-cp1",
                "x": 2531,
                "y": 356
              },
              {
                "id": "a0-cp2",
                "x": 3953,
                "y": 299
              }
            ],
            "chests": [
              {
                "id": "a0-c1-ch",
                "x": 1583,
                "y": 351,
                "reward": "shield"
              },
              {
                "id": "a0-c2-ch",
                "x": 2327,
                "y": 284,
                "reward": "heart"
              }
            ],
            "twist": "classic",
            "storyBubble": "Заряжай бластер!"
          },
          {
            "index": 1,
            "title": "Астероидный мост",
            "introLine": "Перепрыгивай с метеорита на метеорит и уворачивайся!",
            "archetype": "obby",
            "biome": "space",
            "skyTop": "#1E1B4B",
            "skyBottom": "#312E81",
            "groundTop": "#38BDF8",
            "groundBody": "#1E293B",
            "platColor": "#818CF8",
            "worldWidth": 4605,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 485
            },
            "goal": {
              "x": 4490,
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
                "id": "a1-c0-ph1",
                "x": 345,
                "y": 525,
                "w": 120,
                "h": 105,
                "kind": "solid"
              },
              {
                "id": "a1-c0-ph2",
                "x": 555,
                "y": 480,
                "w": 120,
                "h": 140,
                "kind": "solid"
              },
              {
                "id": "a1-c0-ph3",
                "x": 765,
                "y": 505,
                "w": 165,
                "h": 125,
                "kind": "solid"
              },
              {
                "id": "a1-c1-g",
                "x": 990,
                "y": 477,
                "w": 380,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c1-cr1",
                "x": 1075,
                "y": 441,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c1-cr2",
                "x": 1115,
                "y": 441,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a1-c1-cr3",
                "x": 1095,
                "y": 403,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "shield"
              },
              {
                "id": "a1-c1-top",
                "x": 1185,
                "y": 362,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c2-in",
                "x": 1430,
                "y": 418,
                "w": 135,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c2-w1",
                "x": 1615,
                "y": 380,
                "w": 52,
                "h": 165,
                "kind": "solid"
              },
              {
                "id": "a1-c2-floor",
                "x": 1672,
                "y": 453,
                "w": 108,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a1-c2-w2",
                "x": 1785,
                "y": 220,
                "w": 54,
                "h": 200,
                "kind": "solid"
              },
              {
                "id": "a1-c2-w3",
                "x": 1915,
                "y": 283,
                "w": 54,
                "h": 170,
                "kind": "solid"
              },
              {
                "id": "a1-c2-out",
                "x": 2045,
                "y": 343,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-in",
                "x": 2290,
                "y": 339,
                "w": 140,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a1-c3-cr1",
                "x": 2440,
                "y": 339,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c3-cr2",
                "x": 2482,
                "y": 339,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a1-c3-wall",
                "x": 2528,
                "y": 167,
                "w": 46,
                "h": 200,
                "kind": "solid"
              },
              {
                "id": "a1-c3-pit",
                "x": 2435,
                "y": 494,
                "w": 335,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-bnc",
                "x": 2692,
                "y": 478,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a1-c3-out",
                "x": 2825,
                "y": 406,
                "w": 180,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c4-in",
                "x": 3065,
                "y": 365,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c4-bst",
                "x": 3155,
                "y": 351,
                "w": 96,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c4-sky1",
                "x": 3437,
                "y": 293,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c4-cr1",
                "x": 3457,
                "y": 257,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c4-cr2",
                "x": 3457,
                "y": 219,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a1-c4-bst2",
                "x": 3541,
                "y": 279,
                "w": 86,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c4-sky2",
                "x": 3852,
                "y": 279,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c4-out",
                "x": 4050,
                "y": 349,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-goalplat",
                "x": 4305,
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
                "x": 385,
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
                "x": 551,
                "y": 375,
                "w": 48,
                "h": 48,
                "speed": 78,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              },
              {
                "id": "a1-ef2",
                "x": 847,
                "y": 400,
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
                "x": 1180,
                "y": 443
              },
              {
                "id": "a1-i2",
                "x": 1497,
                "y": 384
              },
              {
                "id": "a1-i3",
                "x": 1726,
                "y": 419
              },
              {
                "id": "a1-i4",
                "x": 2360,
                "y": 305
              },
              {
                "id": "a1-i5",
                "x": 2602,
                "y": 460
              },
              {
                "id": "a1-i6",
                "x": 2915,
                "y": 372
              },
              {
                "id": "a1-i7",
                "x": 3115,
                "y": 331
              },
              {
                "id": "a1-i8",
                "x": 3924,
                "y": 245
              },
              {
                "id": "a1-i9",
                "x": 4380,
                "y": 330
              }
            ],
            "checkpoints": [
              {
                "id": "a1-cp1",
                "x": 2128,
                "y": 343
              },
              {
                "id": "a1-cp2",
                "x": 4133,
                "y": 349
              }
            ],
            "chests": [
              {
                "id": "a1-c1-ch",
                "x": 1258,
                "y": 362,
                "reward": "heart"
              },
              {
                "id": "a1-c2-ch",
                "x": 1812,
                "y": 220,
                "reward": "boost"
              }
            ],
            "twist": "low_gravity",
            "storyBubble": "Низкая гравитация!",
            "meteors": true
          },
          {
            "index": 2,
            "title": "Флагман НЛО",
            "introLine": "Уходи от шторма лучей и пробей щит Командира НЛО ударом вниз!",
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
              },
              {
                "id": "a2-ul",
                "x": 145,
                "y": 310,
                "w": 170,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-ur",
                "x": 685,
                "y": 310,
                "w": 170,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-uc",
                "x": 430,
                "y": 214,
                "w": 160,
                "h": 22,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [],
            "items": [],
            "checkpoints": [],
            "updrafts": [
              {
                "id": "a2-u1",
                "x": 336,
                "y": 175,
                "w": 72,
                "h": 235,
                "power": 1480
              },
              {
                "id": "a2-u2",
                "x": 882,
                "y": 175,
                "w": 72,
                "h": 235,
                "power": 1480
              }
            ],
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
            "storyBubble": "Пробьём щит!"
          }
        ]
      }
    }
  },
  {
    "id": "sample-sticker-candy-unicorn",
    "definition": {
      "mode": "platformer",
      "subgenre": "obby",
      "title": "Единорог и Страна Пончиков",
      "summary": "Сладкое приключение с розовыми платформами, пончиками и весёлым призраком.",
      "introLine": "Единорог скачет в Конфетное Королевство за золотым кубком!",
      "victoryLine": "Кубок Сладостей наш! Праздник начинается!",
      "genre": "Стикер-платформер",
      "themeId": "magic-forest",
      "accentColor": "#EC4899",
      "coverArt": "catPizza",
      "controlsHint": "Стик — бег и удар вниз, A — двойной прыжок и от стен, B — звёздный рывок",
      "difficulty": "easy",
      "palette": {
        "sky": "#FBCFE8",
        "ground": "#F472B6",
        "platform": "#FB7185",
        "accent": "#EC4899",
        "hazard": "#BE123C"
      },
      "hero": {
        "name": "Конфетный Единорог",
        "sprite": "unicorn",
        "color": "#F472B6",
        "speed": 78,
        "jumpForce": 162,
        "gravity": 310,
        "maxJumps": 2,
        "dashEnabled": false,
        "action": "dash",
        "hat": "none",
        "accessory": "wings"
      },
      "stickerPlatformer": {
        "version": 2,
        "heroName": "Конфетный Единорог",
        "ability": "double_jump",
        "speed": 255,
        "jumpPower": 605,
        "gravity": 1240,
        "levelSeed": 1400,
        "twist": "trampoline_chaos",
        "ambient": "candy",
        "lives": 4,
        "victoryLine": "Конфетный Единорог выиграл Золотой Кубок!",
        "sprites": {
          "heroSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"59\" rx=\"15\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><path d=\"M18 46 Q10 42 13 33 Q17 37 19 44 Z\" fill=\"#F472B6\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"23\" y=\"40\" width=\"18\" height=\"13\" rx=\"6\" fill=\"#F472B6\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><ellipse cx=\"32\" cy=\"46\" rx=\"5.5\" ry=\"4.5\" fill=\"#FDF2F8\"/><rect x=\"23\" y=\"51\" width=\"6.5\" height=\"6\" rx=\"2.5\" fill=\"#FACC15\" stroke=\"#1F2329\" stroke-width=\"2.1\"/><rect x=\"34.5\" y=\"51\" width=\"6.5\" height=\"6\" rx=\"2.5\" fill=\"#FACC15\" stroke=\"#1F2329\" stroke-width=\"2.1\"/><path d=\"M28 16 L32 4 L36 16 Z\" fill=\"#FACC15\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M21 20 Q13 18 15 28 Q12 34 19 36\" fill=\"#F472B6\" stroke=\"#1F2329\" stroke-width=\"2.3\" stroke-linecap=\"round\"/><path d=\"M22 18 L19 10 L27 16 Z\" fill=\"#FDF2F8\" stroke=\"#1F2329\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><path d=\"M42 18 L45 10 L37 16 Z\" fill=\"#FDF2F8\" stroke=\"#1F2329\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><ellipse cx=\"32\" cy=\"28\" rx=\"15.5\" ry=\"13\" fill=\"#FFFDFD\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><ellipse cx=\"32\" cy=\"34\" rx=\"8.5\" ry=\"5\" fill=\"#FCE7F3\"/><circle cx=\"25.5\" cy=\"26\" r=\"3.2\" fill=\"#1F2329\"/><circle cx=\"38.5\" cy=\"26\" r=\"3.2\" fill=\"#1F2329\"/><circle cx=\"26.5\" cy=\"24.8\" r=\"1.2\" fill=\"#FFFFFF\"/><circle cx=\"39.5\" cy=\"24.8\" r=\"1.2\" fill=\"#FFFFFF\"/><ellipse cx=\"21.5\" cy=\"30\" rx=\"2.2\" ry=\"1.4\" fill=\"#F472B6\" opacity=\"0.65\"/><ellipse cx=\"42.5\" cy=\"30\" rx=\"2.2\" ry=\"1.4\" fill=\"#F472B6\" opacity=\"0.65\"/><path d=\"M29.5 34 Q32 36.5 34.5 34\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"2\" stroke-linecap=\"round\"/></svg>",
          "enemySvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"56\" rx=\"14\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><path d=\"M16 32 A16 16 0 0 1 48 32 V50 L41 45 L35 50 L29 45 L23 50 L16 45 Z\" fill=\"#C084FC\" stroke=\"#1F2329\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><circle cx=\"26\" cy=\"30\" r=\"3.5\" fill=\"#1F2329\"/><circle cx=\"38\" cy=\"30\" r=\"3.5\" fill=\"#1F2329\"/><circle cx=\"27\" cy=\"28.8\" r=\"1.2\" fill=\"#FFFFFF\"/><circle cx=\"39\" cy=\"28.8\" r=\"1.2\" fill=\"#FFFFFF\"/><ellipse cx=\"22\" cy=\"34.5\" rx=\"2.2\" ry=\"1.3\" fill=\"#F472B6\" opacity=\"0.6\"/><ellipse cx=\"42\" cy=\"34.5\" rx=\"2.2\" ry=\"1.3\" fill=\"#F472B6\" opacity=\"0.6\"/><ellipse cx=\"32\" cy=\"38\" rx=\"3.5\" ry=\"2.5\" fill=\"#1F2329\"/></svg>",
          "itemSvg": "<svg viewBox=\"0 0 64 64\"><circle cx=\"32\" cy=\"32\" r=\"19\" fill=\"#F59E0B\" stroke=\"#1F2329\" stroke-width=\"2.6\"/><path d=\"M14 29 Q22 20 32 20 Q42 20 50 29 Q45 36 39 33 Q32 37 25 33 Q19 36 14 29 Z\" fill=\"#F472B6\" stroke=\"#1F2329\" stroke-width=\"2\"/><circle cx=\"32\" cy=\"32\" r=\"6.5\" fill=\"#FAF9F6\" stroke=\"#1F2329\" stroke-width=\"2.3\"/></svg>",
          "goalSvg": "<svg viewBox=\"0 0 64 64\"><path d=\"M19 14 H45 V28 C45 36 39 41 32 41 C25 41 19 36 19 28 Z\" fill=\"#FACC15\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><path d=\"M19 18 H12 C12 27 16 30 19 30\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><path d=\"M45 18 H52 C52 27 48 30 45 30\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><rect x=\"28\" y=\"41\" width=\"8\" height=\"8\" fill=\"#EAB308\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"21\" y=\"49\" width=\"22\" height=\"7\" rx=\"2.5\" fill=\"#B45309\" stroke=\"#1F2329\" stroke-width=\"2.4\"/></svg>",
          "heroLabel": "Единорог",
          "enemyLabel": "Сладкий призрак",
          "itemLabel": "Пончик",
          "goalLabel": "Золотой кубок",
          "visualBrief": "Розовый единорог с золотым рогом и сладкой гривой"
        },
        "acts": [
          {
            "index": 0,
            "title": "Зефирные облака",
            "introLine": "Легко прыгай по сладким островам!",
            "archetype": "obby",
            "biome": "candy",
            "skyTop": "#FBCFE8",
            "skyBottom": "#FFF1F2",
            "groundTop": "#F472B6",
            "groundBody": "#9D174D",
            "platColor": "#FB7185",
            "worldWidth": 4410,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 485
            },
            "goal": {
              "x": 4295,
              "y": 260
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
                "id": "a0-c0-ph1",
                "x": 345,
                "y": 525,
                "w": 120,
                "h": 105,
                "kind": "solid"
              },
              {
                "id": "a0-c0-ph2",
                "x": 555,
                "y": 480,
                "w": 120,
                "h": 140,
                "kind": "solid"
              },
              {
                "id": "a0-c0-ph3",
                "x": 765,
                "y": 505,
                "w": 165,
                "h": 125,
                "kind": "solid"
              },
              {
                "id": "a0-c1-in",
                "x": 990,
                "y": 468,
                "w": 130,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a0-c1-mx1",
                "x": 1180,
                "y": 456,
                "w": 120,
                "h": 22,
                "kind": "moving",
                "moveAxis": "x",
                "moveRange": 44,
                "moveSpeed": 64
              },
              {
                "id": "a0-c1-my1",
                "x": 1370,
                "y": 414,
                "w": 125,
                "h": 22,
                "kind": "moving",
                "moveAxis": "y",
                "moveRange": 40,
                "moveSpeed": 56
              },
              {
                "id": "a0-c1-mx2",
                "x": 1565,
                "y": 386,
                "w": 120,
                "h": 22,
                "kind": "moving",
                "moveAxis": "x",
                "moveRange": 44,
                "moveSpeed": 68
              },
              {
                "id": "a0-c1-out",
                "x": 1750,
                "y": 400,
                "w": 175,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c2-in",
                "x": 1985,
                "y": 395,
                "w": 145,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c2-wl",
                "x": 2169,
                "y": 263,
                "w": 46,
                "h": 100,
                "kind": "solid"
              },
              {
                "id": "a0-c2-floor",
                "x": 2221,
                "y": 413,
                "w": 100,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c2-wr",
                "x": 2327,
                "y": 260,
                "w": 46,
                "h": 151,
                "kind": "solid"
              },
              {
                "id": "a0-c2-crown",
                "x": 2423,
                "y": 260,
                "w": 140,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c2-out",
                "x": 2435,
                "y": 359,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-in",
                "x": 2680,
                "y": 380,
                "w": 175,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-bnc",
                "x": 2765,
                "y": 364,
                "w": 64,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c3-mid",
                "x": 2895,
                "y": 270,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c3-sky",
                "x": 2895,
                "y": 165,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c3-out",
                "x": 3115,
                "y": 330,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-outcr",
                "x": 3195,
                "y": 294,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c4-in",
                "x": 3360,
                "y": 354,
                "w": 205,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-bst",
                "x": 3380,
                "y": 340,
                "w": 84,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a0-c4-bnc",
                "x": 3490,
                "y": 338,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c4-sky",
                "x": 3635,
                "y": 222,
                "w": 180,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c4-low",
                "x": 3625,
                "y": 376,
                "w": 155,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-out",
                "x": 3865,
                "y": 309,
                "w": 175,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-goalplat",
                "x": 4110,
                "y": 324,
                "w": 300,
                "h": 32,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a0-e0",
                "x": 823,
                "y": 457,
                "w": 48,
                "h": 48,
                "speed": 62,
                "range": 48,
                "fly": false,
                "behavior": "hop"
              },
              {
                "id": "a0-e1",
                "x": 1813,
                "y": 352,
                "w": 48,
                "h": 48,
                "speed": 67,
                "range": 53,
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
                "x": 405,
                "y": 491
              },
              {
                "id": "a0-i2",
                "x": 615,
                "y": 446
              },
              {
                "id": "a0-i3",
                "x": 1055,
                "y": 434
              },
              {
                "id": "a0-i4",
                "x": 2057,
                "y": 361
              },
              {
                "id": "a0-i5",
                "x": 2271,
                "y": 379
              },
              {
                "id": "a0-i6",
                "x": 2723,
                "y": 346
              },
              {
                "id": "a0-i7",
                "x": 2972,
                "y": 236
              },
              {
                "id": "a0-i8",
                "x": 3161,
                "y": 296
              },
              {
                "id": "a0-i9",
                "x": 3725,
                "y": 188
              },
              {
                "id": "a0-i10",
                "x": 3702,
                "y": 342
              },
              {
                "id": "a0-i11",
                "x": 4185,
                "y": 290
              }
            ],
            "checkpoints": [
              {
                "id": "a0-cp1",
                "x": 2518,
                "y": 359
              },
              {
                "id": "a0-cp2",
                "x": 3943,
                "y": 309
              }
            ],
            "chests": [
              {
                "id": "a0-c2-ch",
                "x": 2493,
                "y": 260,
                "reward": "shield"
              },
              {
                "id": "a0-c3-ch",
                "x": 2972,
                "y": 165,
                "reward": "boost"
              }
            ],
            "twist": "classic",
            "storyBubble": "За пончиками!"
          },
          {
            "index": 1,
            "title": "Карамельный парк",
            "introLine": "Собирай пончики и подпрыгивай на весёлых батутах!",
            "archetype": "run",
            "biome": "candy",
            "skyTop": "#FBCFE8",
            "skyBottom": "#FFF1F2",
            "groundTop": "#F472B6",
            "groundBody": "#9D174D",
            "platColor": "#FB7185",
            "worldWidth": 5120,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 500
            },
            "goal": {
              "x": 5005,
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
                "kind": "bounce"
              },
              {
                "id": "a1-c0-s2",
                "x": 770,
                "y": 470,
                "w": 145,
                "h": 24,
                "kind": "solid"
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
                "id": "a1-c1-bot",
                "x": 1465,
                "y": 465,
                "w": 420,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c1-bnc",
                "x": 1505,
                "y": 449,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a1-c1-mid",
                "x": 1590,
                "y": 350,
                "w": 120,
                "h": 22,
                "kind": "bounce"
              },
              {
                "id": "a1-c1-sky",
                "x": 1730,
                "y": 255,
                "w": 155,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c2-in",
                "x": 1945,
                "y": 400,
                "w": 135,
                "h": 26,
                "kind": "bounce"
              },
              {
                "id": "a1-c2-w1",
                "x": 2130,
                "y": 362,
                "w": 52,
                "h": 165,
                "kind": "solid"
              },
              {
                "id": "a1-c2-floor",
                "x": 2187,
                "y": 435,
                "w": 108,
                "h": 24,
                "kind": "bounce"
              },
              {
                "id": "a1-c2-w2",
                "x": 2300,
                "y": 202,
                "w": 54,
                "h": 200,
                "kind": "solid"
              },
              {
                "id": "a1-c2-w3",
                "x": 2430,
                "y": 265,
                "w": 54,
                "h": 170,
                "kind": "solid"
              },
              {
                "id": "a1-c2-out",
                "x": 2560,
                "y": 325,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-in",
                "x": 2805,
                "y": 340,
                "w": 140,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a1-c3-cr1",
                "x": 2955,
                "y": 340,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c3-cr2",
                "x": 2997,
                "y": 340,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a1-c3-wall",
                "x": 3043,
                "y": 168,
                "w": 46,
                "h": 200,
                "kind": "solid"
              },
              {
                "id": "a1-c3-pit",
                "x": 2950,
                "y": 495,
                "w": 335,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c3-bnc",
                "x": 3207,
                "y": 479,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a1-c3-out",
                "x": 3340,
                "y": 407,
                "w": 180,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c4-in",
                "x": 3580,
                "y": 365,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-c4-bst",
                "x": 3670,
                "y": 351,
                "w": 96,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c4-sky1",
                "x": 3952,
                "y": 293,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c4-cr1",
                "x": 3972,
                "y": 257,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a1-c4-cr2",
                "x": 3972,
                "y": 219,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a1-c4-bst2",
                "x": 4056,
                "y": 279,
                "w": 86,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a1-c4-sky2",
                "x": 4367,
                "y": 279,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a1-c4-out",
                "x": 4565,
                "y": 349,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a1-goalplat",
                "x": 4820,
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
                "x": 4633,
                "y": 301,
                "w": 48,
                "h": 48,
                "speed": 62,
                "range": 58,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a1-e1",
                "x": 1293,
                "y": 382,
                "w": 48,
                "h": 48,
                "speed": 69,
                "range": 53,
                "fly": false,
                "behavior": "hop"
              },
              {
                "id": "a1-ef2",
                "x": 411,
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
                "x": 842,
                "y": 436
              },
              {
                "id": "a1-i2",
                "x": 1675,
                "y": 431
              },
              {
                "id": "a1-i3",
                "x": 2875,
                "y": 306
              },
              {
                "id": "a1-i4",
                "x": 3117,
                "y": 461
              },
              {
                "id": "a1-i5",
                "x": 3630,
                "y": 331
              },
              {
                "id": "a1-i6",
                "x": 4439,
                "y": 245
              },
              {
                "id": "a1-i7",
                "x": 4895,
                "y": 330
              }
            ],
            "checkpoints": [
              {
                "id": "a1-cp1",
                "x": 2643,
                "y": 325
              },
              {
                "id": "a1-cp2",
                "x": 3421,
                "y": 407
              }
            ],
            "chests": [
              {
                "id": "a1-c1-ch",
                "x": 1807,
                "y": 255,
                "reward": "heart"
              },
              {
                "id": "a1-c2-ch",
                "x": 2327,
                "y": 202,
                "reward": "shield"
              }
            ],
            "twist": "trampoline_chaos",
            "storyBubble": "Прыг-скок по батутам!"
          },
          {
            "index": 2,
            "title": "Башня Торта",
            "introLine": "Оттолкнись от кремовых стен и доберись до кубка!",
            "archetype": "tower",
            "biome": "candy",
            "skyTop": "#FBCFE8",
            "skyBottom": "#FFF1F2",
            "groundTop": "#F472B6",
            "groundBody": "#9D174D",
            "platColor": "#FB7185",
            "worldWidth": 1120,
            "worldHeight": 1992,
            "spawn": {
              "x": 95,
              "y": 1852
            },
            "goal": {
              "x": 493,
              "y": 116
            },
            "platforms": [
              {
                "id": "a2-base",
                "x": 0,
                "y": 1912,
                "w": 1120,
                "h": 80,
                "kind": "solid"
              },
              {
                "id": "a2-t0",
                "x": 95,
                "y": 1800,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-t1",
                "x": 368,
                "y": 1688,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-t2",
                "x": 105,
                "y": 1576,
                "w": 210,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-t3",
                "x": 378,
                "y": 1464,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-t4",
                "x": 658,
                "y": 1278,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-t5",
                "x": 788,
                "y": 1166,
                "w": 185,
                "h": 22,
                "kind": "moving",
                "moveAxis": "x",
                "moveRange": 48,
                "moveSpeed": 62
              },
              {
                "id": "a2-t6",
                "x": 628,
                "y": 1054,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-tb6",
                "x": 690,
                "y": 1038,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a2-t7",
                "x": 368,
                "y": 852,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-t8",
                "x": 618,
                "y": 740,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-t9",
                "x": 358,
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
                "x": 628,
                "y": 516,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-t11",
                "x": 293,
                "y": 404,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-tbst11",
                "x": 344,
                "y": 390,
                "w": 84,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a2-t12",
                "x": 688,
                "y": 292,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-twm0",
                "x": 377,
                "y": 1264,
                "w": 44,
                "h": 128,
                "kind": "solid"
              },
              {
                "id": "a2-twm1",
                "x": 511,
                "y": 1264,
                "w": 44,
                "h": 128,
                "kind": "solid"
              },
              {
                "id": "a2-top",
                "x": 303,
                "y": 180,
                "w": 340,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a2-tw1",
                "x": 648,
                "y": 1676,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-tqb1",
                "x": 698,
                "y": 1574,
                "w": 46,
                "h": 36,
                "kind": "qblock",
                "qReward": "shield"
              },
              {
                "id": "a2-twall0",
                "x": 879,
                "y": 613,
                "w": 44,
                "h": 175,
                "kind": "solid"
              },
              {
                "id": "a2-twall1",
                "x": 889,
                "y": 379,
                "w": 44,
                "h": 185,
                "kind": "solid"
              },
              {
                "id": "a2-tcr1",
                "x": 133,
                "y": 1540,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a2-tcr2",
                "x": 173,
                "y": 1540,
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
                "x": 190,
                "y": 1695,
                "w": 48,
                "h": 48,
                "speed": 60,
                "range": 56,
                "fly": true,
                "behavior": "fly"
              },
              {
                "id": "a2-ef1",
                "x": 406,
                "y": 1583,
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
                "y": 1878
              },
              {
                "id": "a2-i1",
                "x": 262,
                "y": 1542
              },
              {
                "id": "a2-i2",
                "x": 470,
                "y": 1430
              },
              {
                "id": "a2-i3",
                "x": 460,
                "y": 818
              },
              {
                "id": "a2-i4",
                "x": 388,
                "y": 146
              }
            ],
            "checkpoints": [
              {
                "id": "a2-tcp1",
                "x": 741,
                "y": 1278
              },
              {
                "id": "a2-tcp2",
                "x": 711,
                "y": 516
              }
            ],
            "updrafts": [
              {
                "id": "a2-tup1",
                "x": 1016,
                "y": 404,
                "w": 76,
                "h": 360,
                "power": 1520
              }
            ],
            "keys": [
              {
                "id": "a2-tk1",
                "x": 711,
                "y": 698
              }
            ],
            "twist": "classic",
            "storyBubble": "К вершине торта!"
          }
        ]
      }
    }
  },
  {
    "id": "sample-sticker-pirate-fox",
    "definition": {
      "mode": "platformer",
      "subgenre": "jumper",
      "title": "Лис-Пират: Золотой Флаг",
      "summary": "Отважный лис в треуголке ищет сундуки с монетами в жаркой пустыне и лавовых пещерах.",
      "introLine": "Капитан Лис выходит на охоту за сокровищами древнего острова!",
      "victoryLine": "Флаг поднят! Лис-Пират стал самым главным капитаном!",
      "genre": "Стикер-платформер",
      "themeId": "pirates",
      "accentColor": "#F97316",
      "coverArt": "dino",
      "controlsHint": "Стик — бег и удар вниз, A — двойной прыжок и от стен, B — рывок",
      "difficulty": "normal",
      "palette": {
        "sky": "#FDE68A",
        "ground": "#F59E0B",
        "platform": "#D97706",
        "accent": "#F97316",
        "hazard": "#DC2626"
      },
      "hero": {
        "name": "Лис-Пират",
        "sprite": "pirate",
        "color": "#F97316",
        "speed": 82,
        "jumpForce": 158,
        "gravity": 320,
        "maxJumps": 1,
        "dashEnabled": true,
        "action": "dash",
        "hat": "pirate_hat",
        "accessory": "cape"
      },
      "stickerPlatformer": {
        "version": 2,
        "heroName": "Лис-Пират",
        "ability": "dash",
        "speed": 265,
        "jumpPower": 562,
        "gravity": 1280,
        "levelSeed": 1500,
        "twist": "boss_rush",
        "ambient": "adventure",
        "lives": 3,
        "victoryLine": "Сокровища острова найдены, флаг капитана поднят!",
        "sprites": {
          "heroSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"59\" rx=\"16\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><path d=\"M16 47 C7 45 5 35 12 31 C16 29 20 35 19 44 Z\" fill=\"#F97316\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M10 34 C12 31 15 32 16 36 C12 38 9 37 10 34 Z\" fill=\"#FFF7ED\"/><rect x=\"23\" y=\"40\" width=\"18\" height=\"13\" rx=\"6\" fill=\"#DC2626\" stroke=\"#1F2329\" stroke-width=\"2.4\"/><path d=\"M27 41 V52 M37 41 V52\" stroke=\"#1E293B\" stroke-width=\"2.5\"/><circle cx=\"20\" cy=\"45\" r=\"3.4\" fill=\"#F97316\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><circle cx=\"44\" cy=\"45\" r=\"3.4\" fill=\"#F97316\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"23\" y=\"51\" width=\"7\" height=\"6.5\" rx=\"3\" fill=\"#475569\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"34\" y=\"51\" width=\"7\" height=\"6.5\" rx=\"3\" fill=\"#475569\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><path d=\"M18 25 L14 10 L27 18 Z\" fill=\"#FB923C\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M46 25 L50 10 L37 18 Z\" fill=\"#FB923C\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M18 22 L16.5 14 L24 18 Z\" fill=\"#FED7AA\"/><path d=\"M46 22 L47.5 14 L40 18 Z\" fill=\"#FED7AA\"/><ellipse cx=\"32\" cy=\"28\" rx=\"16.5\" ry=\"13.5\" fill=\"#F97316\" stroke=\"#1F2329\" stroke-width=\"2.5\"/><path d=\"M17 30 Q24 27 32 33 Q40 27 47 30 Q45 41 32 41.5 Q19 41 17 30 Z\" fill=\"#FFF7ED\"/><line x1=\"17\" y1=\"22\" x2=\"47\" y2=\"26\" stroke=\"#1F2329\" stroke-width=\"2.2\"/><rect x=\"21\" y=\"23\" width=\"8.5\" height=\"7\" rx=\"3.5\" fill=\"#1E293B\" stroke=\"#1F2329\" stroke-width=\"2\"/><circle cx=\"38.5\" cy=\"27.5\" r=\"3.8\" fill=\"#1F2329\"/><circle cx=\"39.8\" cy=\"26.2\" r=\"1.4\" fill=\"#FFFFFF\"/><circle cx=\"37.5\" cy=\"29\" r=\"0.7\" fill=\"#FFFFFF\"/><ellipse cx=\"32\" cy=\"33\" rx=\"2.5\" ry=\"1.8\" fill=\"#1F2329\"/><path d=\"M29 36.2 Q32 38.5 35 36.2\" fill=\"none\" stroke=\"#1F2329\" stroke-width=\"2\" stroke-linecap=\"round\"/><path d=\"M15 18 Q32 9 49 18 L45 11 Q32 14 19 11 Z\" fill=\"#1E293B\" stroke=\"#1F2329\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><circle cx=\"32\" cy=\"13.5\" r=\"2.2\" fill=\"#FACC15\"/></svg>",
          "enemySvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"56\" rx=\"16\" ry=\"3.2\" fill=\"#1F2329\" opacity=\"0.16\"/><polygon points=\"16,18 32,10 48,18 52,38 42,50 22,50 12,38\" fill=\"#57534E\" stroke=\"#1F2329\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><rect x=\"20\" y=\"24\" width=\"8\" height=\"6\" rx=\"2\" fill=\"#FB923C\" stroke=\"#1F2329\" stroke-width=\"1.6\"/><rect x=\"36\" y=\"24\" width=\"8\" height=\"6\" rx=\"2\" fill=\"#FB923C\" stroke=\"#1F2329\" stroke-width=\"1.6\"/><circle cx=\"24\" cy=\"27\" r=\"1.4\" fill=\"#FEF08A\"/><circle cx=\"40\" cy=\"27\" r=\"1.4\" fill=\"#FEF08A\"/><path d=\"M24 38 L32 34 L40 38\" fill=\"none\" stroke=\"#F97316\" stroke-width=\"3\" stroke-linecap=\"round\"/></svg>",
          "itemSvg": "<svg viewBox=\"0 0 64 64\"><circle cx=\"32\" cy=\"32\" r=\"19\" fill=\"#FACC15\" stroke=\"#1F2329\" stroke-width=\"2.6\"/><circle cx=\"32\" cy=\"32\" r=\"12.5\" fill=\"#FEF08A\" stroke=\"#CA8A04\" stroke-width=\"2\"/><rect x=\"29.5\" y=\"24\" width=\"5\" height=\"16\" rx=\"2\" fill=\"#CA8A04\"/></svg>",
          "goalSvg": "<svg viewBox=\"0 0 64 64\"><rect x=\"16\" y=\"10\" width=\"5\" height=\"46\" rx=\"2\" fill=\"#1E293B\" stroke=\"#1F2329\" stroke-width=\"2.1\"/><path d=\"M21 12 L52 20 L21 32 Z\" fill=\"#10B981\" stroke=\"#1F2329\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><ellipse cx=\"18.5\" cy=\"56\" rx=\"8\" ry=\"3\" fill=\"#64748B\" stroke=\"#1F2329\" stroke-width=\"2\"/></svg>",
          "bossSvg": "<svg viewBox=\"0 0 64 64\"><ellipse cx=\"32\" cy=\"58\" rx=\"15\" ry=\"3.5\" fill=\"#111827\" opacity=\"0.18\"/><rect x=\"21\" y=\"40\" width=\"22\" height=\"12\" rx=\"3\" fill=\"#94A3B8\" stroke=\"#111827\" stroke-width=\"2.2\"/><rect x=\"17\" y=\"13\" width=\"30\" height=\"25\" rx=\"10\" fill=\"#57534E\" stroke=\"#111827\" stroke-width=\"2.8\"/><rect x=\"19\" y=\"38\" width=\"26\" height=\"14\" rx=\"5\" fill=\"#FB923C\" stroke=\"#111827\" stroke-width=\"2.6\"/><line x1=\"32\" y1=\"38\" x2=\"32\" y2=\"52\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"26\" cy=\"26\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"38\" cy=\"26\" r=\"3.4\" fill=\"#FFFFFF\" stroke=\"#111827\" stroke-width=\"2\"/><circle cx=\"27\" cy=\"26\" r=\"1.6\" fill=\"#111827\"/><circle cx=\"39\" cy=\"26\" r=\"1.6\" fill=\"#111827\"/><path d=\"M22 21 L29 24 M42 21 L35 24\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><path d=\"M27 34 Q32 31 37 34\" fill=\"none\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><path d=\"M21 17 Q14 9 19 4 Q23 9 25 15 Z\" fill=\"#DC2626\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><path d=\"M43 17 Q50 9 45 4 Q41 9 39 15 Z\" fill=\"#DC2626\" stroke=\"#111827\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><line x1=\"49\" y1=\"45\" x2=\"53\" y2=\"23\" stroke=\"#92400E\" stroke-width=\"2.8\" stroke-linecap=\"round\"/><rect x=\"45\" y=\"16\" width=\"14\" height=\"9\" rx=\"2.5\" fill=\"#64748B\" stroke=\"#111827\" stroke-width=\"2.2\"/></svg>",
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
            "introLine": "Собери золотые дублоны и обогни големов!",
            "archetype": "run",
            "biome": "desert",
            "skyTop": "#FDE68A",
            "skyBottom": "#FFFBEB",
            "groundTop": "#F59E0B",
            "groundBody": "#92400E",
            "platColor": "#D97706",
            "worldWidth": 4345,
            "worldHeight": 640,
            "spawn": {
              "x": 75,
              "y": 500
            },
            "goal": {
              "x": 4230,
              "y": 317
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
                "y": 547,
                "w": 330,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c0-qb1",
                "x": 480,
                "y": 445,
                "w": 46,
                "h": 36,
                "kind": "qblock",
                "qReward": "coins"
              },
              {
                "id": "a0-c0-qb2",
                "x": 585,
                "y": 445,
                "w": 46,
                "h": 36,
                "kind": "qblock",
                "qReward": "heart"
              },
              {
                "id": "a0-c0-top",
                "x": 505,
                "y": 367,
                "w": 140,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c1-in",
                "x": 800,
                "y": 525,
                "w": 185,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a0-c1-bridge",
                "x": 990,
                "y": 525,
                "w": 375,
                "h": 22,
                "kind": "bridge",
                "triggerId": "a0-c1-br"
              },
              {
                "id": "a0-c1-gate0",
                "x": 1073,
                "y": 377,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-c1-gate1",
                "x": 1073,
                "y": 319,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-c1-gate2",
                "x": 1073,
                "y": 261,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-c1-gate3",
                "x": 1073,
                "y": 203,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-c1-gate4",
                "x": 1073,
                "y": 145,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-c1-gate5",
                "x": 1073,
                "y": 87,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-c1-gate6",
                "x": 1073,
                "y": 29,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-c1-gate7",
                "x": 1073,
                "y": -29,
                "w": 210,
                "h": 56,
                "kind": "solid"
              },
              {
                "id": "a0-c1-out",
                "x": 1370,
                "y": 525,
                "w": 185,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a0-c1-top",
                "x": 1395,
                "y": 437,
                "w": 135,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c2-in",
                "x": 1615,
                "y": 453,
                "w": 145,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c2-wl",
                "x": 1799,
                "y": 321,
                "w": 46,
                "h": 100,
                "kind": "solid"
              },
              {
                "id": "a0-c2-floor",
                "x": 1851,
                "y": 471,
                "w": 100,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c2-wr",
                "x": 1957,
                "y": 318,
                "w": 46,
                "h": 151,
                "kind": "solid"
              },
              {
                "id": "a0-c2-crown",
                "x": 2053,
                "y": 318,
                "w": 140,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c2-out",
                "x": 2065,
                "y": 417,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-in",
                "x": 2310,
                "y": 390,
                "w": 150,
                "h": 24,
                "kind": "solid"
              },
              {
                "id": "a0-c3-pit",
                "x": 2468,
                "y": 515,
                "w": 325,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c3-cr1",
                "x": 2520,
                "y": 479,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c3-cr2",
                "x": 2560,
                "y": 479,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a0-c3-cr3",
                "x": 2600,
                "y": 479,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c3-cr4",
                "x": 2560,
                "y": 441,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "shield"
              },
              {
                "id": "a0-c3-bnc",
                "x": 2712,
                "y": 499,
                "w": 62,
                "h": 16,
                "kind": "bounce"
              },
              {
                "id": "a0-c3-out",
                "x": 2845,
                "y": 427,
                "w": 180,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-in",
                "x": 3085,
                "y": 366,
                "w": 200,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-c4-bst",
                "x": 3150,
                "y": 352,
                "w": 88,
                "h": 14,
                "kind": "boost"
              },
              {
                "id": "a0-c4-sky1",
                "x": 3370,
                "y": 270,
                "w": 185,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c4-cr1",
                "x": 3447,
                "y": 234,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "coins"
              },
              {
                "id": "a0-c4-cr2",
                "x": 3447,
                "y": 196,
                "w": 36,
                "h": 36,
                "kind": "breakable",
                "qReward": "boost"
              },
              {
                "id": "a0-c4-sky2",
                "x": 3640,
                "y": 254,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c4-low1",
                "x": 3350,
                "y": 378,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c4-low2",
                "x": 3570,
                "y": 372,
                "w": 145,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a0-c4-out",
                "x": 3790,
                "y": 366,
                "w": 185,
                "h": 26,
                "kind": "solid"
              },
              {
                "id": "a0-goalplat",
                "x": 4045,
                "y": 381,
                "w": 300,
                "h": 32,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [
              {
                "id": "a0-e0",
                "x": 2361,
                "y": 342,
                "w": 48,
                "h": 48,
                "speed": 79,
                "range": 41,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a0-e1",
                "x": 2911,
                "y": 379,
                "w": 48,
                "h": 48,
                "speed": 82,
                "range": 56,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a0-ef2",
                "x": 879,
                "y": 420,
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
                "x": 255,
                "y": 526
              },
              {
                "id": "a0-i1",
                "x": 575,
                "y": 333
              },
              {
                "id": "a0-i2",
                "x": 1687,
                "y": 419
              },
              {
                "id": "a0-i3",
                "x": 1901,
                "y": 437
              },
              {
                "id": "a0-i4",
                "x": 2669,
                "y": 481
              },
              {
                "id": "a0-i5",
                "x": 3416,
                "y": 236
              },
              {
                "id": "a0-i6",
                "x": 3712,
                "y": 220
              },
              {
                "id": "a0-i7",
                "x": 3422,
                "y": 344
              },
              {
                "id": "a0-i8",
                "x": 3642,
                "y": 338
              },
              {
                "id": "a0-i9",
                "x": 4120,
                "y": 347
              }
            ],
            "checkpoints": [
              {
                "id": "a0-cp1",
                "x": 2148,
                "y": 417
              },
              {
                "id": "a0-cp2",
                "x": 3873,
                "y": 366
              }
            ],
            "switches": [
              {
                "id": "a0-c1-sw",
                "x": 860,
                "y": 525,
                "targetId": "a0-c1-br"
              }
            ],
            "chests": [
              {
                "id": "a0-c1-ch",
                "x": 1462,
                "y": 437,
                "reward": "boost"
              },
              {
                "id": "a0-c2-ch",
                "x": 2123,
                "y": 318,
                "reward": "boost"
              }
            ],
            "twist": "classic",
            "storyBubble": "Вперёд, капитан!"
          },
          {
            "index": 1,
            "title": "Скала Капитана",
            "introLine": "Поднимись по скалам к пиратской вышке!",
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
                "y": 1304,
                "w": 44,
                "h": 124,
                "kind": "solid"
              },
              {
                "id": "a1-twm1",
                "x": 700,
                "y": 1304,
                "w": 44,
                "h": 124,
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
                "id": "a1-e0",
                "x": 896,
                "y": 1738,
                "w": 48,
                "h": 48,
                "speed": 84,
                "range": 68,
                "fly": false,
                "behavior": "patrol"
              },
              {
                "id": "a1-e1",
                "x": 626,
                "y": 236,
                "w": 48,
                "h": 48,
                "speed": 88,
                "range": 58,
                "fly": false,
                "behavior": "hop"
              },
              {
                "id": "a1-e2",
                "x": 636,
                "y": 1634,
                "w": 48,
                "h": 48,
                "speed": 88,
                "range": 58,
                "fly": false,
                "behavior": "patrol"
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
            "storyBubble": "По скалам вверх!"
          },
          {
            "index": 2,
            "title": "Пещера Голема",
            "introLine": "Подлови Главного Голема после тарана и атакуй рывком!",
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
              },
              {
                "id": "a2-ul",
                "x": 145,
                "y": 310,
                "w": 170,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-ur",
                "x": 685,
                "y": 310,
                "w": 170,
                "h": 22,
                "kind": "solid"
              },
              {
                "id": "a2-uc",
                "x": 430,
                "y": 214,
                "w": 160,
                "h": 22,
                "kind": "solid"
              }
            ],
            "hazards": [],
            "enemies": [],
            "items": [],
            "checkpoints": [],
            "updrafts": [
              {
                "id": "a2-u1",
                "x": 336,
                "y": 175,
                "w": 72,
                "h": 235,
                "power": 1480
              },
              {
                "id": "a2-u2",
                "x": 882,
                "y": 175,
                "w": 72,
                "h": 235,
                "power": 1480
              }
            ],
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
