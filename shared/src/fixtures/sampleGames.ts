import type { GameDefinition } from "../schemas/game.js";

export interface SampleGameEntry {
  id: string;
  definition: GameDefinition;
}

export const SAMPLE_GAME_ENTRIES: SampleGameEntry[] = [
  {
    "id": "sample-platformer-snow-knight",
    "definition": {
      "mode": "platformer",
      "subgenre": "classic",
      "title": "Рыцарь Снежного Пика",
      "summary": "Пройди через туманный лес и ледяные склоны к башне замка.",
      "introLine": "Рыцарь спешит на вершину Снежного Пика за короной!",
      "victoryLine": "Корона возвращена! Замок снова в безопасности!",
      "genre": "Классика",
      "themeId": "detectives",
      "accentColor": "#6EC1E4",
      "coverArt": "castle",
      "controlsHint": "Стрелки — бег, A — прыжок, B — рывок",
      "difficulty": "normal",
      "palette": {
        "sky": "#1E2D45",
        "ground": "#4A6B5D",
        "platform": "#7C8FA6",
        "accent": "#6EC1E4",
        "hazard": "#C9483B"
      },
      "hero": {
        "name": "Рыцарь",
        "sprite": "knight",
        "color": "#E3B341",
        "speed": 78,
        "jumpForce": 158,
        "gravity": 325,
        "maxJumps": 2,
        "dashEnabled": true,
        "action": "dash",
        "hat": "crown",
        "accessory": "cape",
        "accessoryColor": "#6EC1E4"
      },
      "level": {
        "biome": "forest",
        "weather": "clouds",
        "visualStyle": {
          "backdrop": "sky_day",
          "bgMotif": "trees",
          "tileStyle": "grass",
          "propStyle": "flowers",
          "hazardStyle": "thorns"
        },
        "width": 1081,
        "height": 144,
        "spawn": {
          "x": 18,
          "y": 114
        },
        "goal": {
          "x": 1047,
          "y": 66,
          "sprite": "flag"
        },
        "itemSprite": "coin",
        "platforms": [
          {
            "x": 0,
            "y": 124,
            "w": 70,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 74,
            "y": 122,
            "w": 18,
            "h": 7,
            "kind": "bounce"
          },
          {
            "x": 112,
            "y": 112,
            "w": 32,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 158,
            "y": 112,
            "w": 104,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 160,
            "y": 88,
            "w": 36,
            "h": 7,
            "kind": "solid"
          },
          {
            "x": 214,
            "y": 78,
            "w": 40,
            "h": 7,
            "kind": "solid"
          },
          {
            "x": 278,
            "y": 100,
            "w": 40,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 341,
            "y": 100,
            "w": 64,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 429,
            "y": 100,
            "w": 128,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 447,
            "y": 78,
            "w": 32,
            "h": 7,
            "kind": "solid"
          },
          {
            "x": 485,
            "y": 62,
            "w": 46,
            "h": 7,
            "kind": "solid"
          },
          {
            "x": 581,
            "y": 100,
            "w": 40,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 623,
            "y": 100,
            "w": 28,
            "h": 8,
            "kind": "bounce",
            "bounceForce": 215
          },
          {
            "x": 655,
            "y": 66,
            "w": 44,
            "h": 7,
            "kind": "solid"
          },
          {
            "x": 703,
            "y": 88,
            "w": 48,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 776,
            "y": 88,
            "w": 40,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 822,
            "y": 74,
            "w": 40,
            "h": 7,
            "kind": "solid"
          },
          {
            "x": 870,
            "y": 66,
            "w": 44,
            "h": 7,
            "kind": "solid"
          },
          {
            "x": 920,
            "y": 76,
            "w": 52,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 993,
            "y": 76,
            "w": 76,
            "h": 16,
            "kind": "solid"
          }
        ],
        "enemies": [
          {
            "x": 208,
            "y": 104,
            "sprite": "slime",
            "behavior": "jumper",
            "speed": 26,
            "range": 20,
            "stompable": true
          },
          {
            "x": 515,
            "y": 92,
            "sprite": "slime",
            "behavior": "jumper",
            "speed": 26,
            "range": 20,
            "stompable": true
          },
          {
            "x": 892,
            "y": 58,
            "sprite": "slime",
            "behavior": "jumper",
            "speed": 26,
            "range": 12,
            "stompable": true
          }
        ],
        "coins": [
          {
            "x": 40,
            "y": 114
          },
          {
            "x": 54,
            "y": 114
          },
          {
            "x": 84,
            "y": 98
          },
          {
            "x": 100,
            "y": 92
          },
          {
            "x": 186,
            "y": 102
          },
          {
            "x": 226,
            "y": 102
          },
          {
            "x": 178,
            "y": 78
          },
          {
            "x": 391,
            "y": 90
          },
          {
            "x": 663,
            "y": 56
          },
          {
            "x": 677,
            "y": 50
          },
          {
            "x": 691,
            "y": 56
          },
          {
            "x": 842,
            "y": 64
          },
          {
            "x": 886,
            "y": 56
          },
          {
            "x": 900,
            "y": 56
          },
          {
            "x": 1013,
            "y": 66
          },
          {
            "x": 1027,
            "y": 66
          }
        ],
        "checkpoints": [
          {
            "x": 353,
            "y": 92
          },
          {
            "x": 940,
            "y": 68
          }
        ],
        "teleports": [],
        "powerUps": [
          {
            "x": 234,
            "y": 64,
            "kind": "speed"
          }
        ],
        "name": "Лесная тропа",
        "keys": [
          {
            "x": 508,
            "y": 51
          }
        ]
      },
      "levels": [
        {
          "biome": "forest",
          "weather": "clouds",
          "visualStyle": {
            "backdrop": "sky_day",
            "bgMotif": "trees",
            "tileStyle": "grass",
            "propStyle": "flowers",
            "hazardStyle": "thorns"
          },
          "width": 1081,
          "height": 144,
          "spawn": {
            "x": 18,
            "y": 114
          },
          "goal": {
            "x": 1047,
            "y": 66,
            "sprite": "flag"
          },
          "itemSprite": "coin",
          "platforms": [
            {
              "x": 0,
              "y": 124,
              "w": 70,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 74,
              "y": 122,
              "w": 18,
              "h": 7,
              "kind": "bounce"
            },
            {
              "x": 112,
              "y": 112,
              "w": 32,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 158,
              "y": 112,
              "w": 104,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 160,
              "y": 88,
              "w": 36,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 214,
              "y": 78,
              "w": 40,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 278,
              "y": 100,
              "w": 40,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 341,
              "y": 100,
              "w": 64,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 429,
              "y": 100,
              "w": 128,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 447,
              "y": 78,
              "w": 32,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 485,
              "y": 62,
              "w": 46,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 581,
              "y": 100,
              "w": 40,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 623,
              "y": 100,
              "w": 28,
              "h": 8,
              "kind": "bounce",
              "bounceForce": 215
            },
            {
              "x": 655,
              "y": 66,
              "w": 44,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 703,
              "y": 88,
              "w": 48,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 776,
              "y": 88,
              "w": 40,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 822,
              "y": 74,
              "w": 40,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 870,
              "y": 66,
              "w": 44,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 920,
              "y": 76,
              "w": 52,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 993,
              "y": 76,
              "w": 76,
              "h": 16,
              "kind": "solid"
            }
          ],
          "enemies": [
            {
              "x": 208,
              "y": 104,
              "sprite": "slime",
              "behavior": "jumper",
              "speed": 26,
              "range": 20,
              "stompable": true
            },
            {
              "x": 515,
              "y": 92,
              "sprite": "slime",
              "behavior": "jumper",
              "speed": 26,
              "range": 20,
              "stompable": true
            },
            {
              "x": 892,
              "y": 58,
              "sprite": "slime",
              "behavior": "jumper",
              "speed": 26,
              "range": 12,
              "stompable": true
            }
          ],
          "coins": [
            {
              "x": 40,
              "y": 114
            },
            {
              "x": 54,
              "y": 114
            },
            {
              "x": 84,
              "y": 98
            },
            {
              "x": 100,
              "y": 92
            },
            {
              "x": 186,
              "y": 102
            },
            {
              "x": 226,
              "y": 102
            },
            {
              "x": 178,
              "y": 78
            },
            {
              "x": 391,
              "y": 90
            },
            {
              "x": 663,
              "y": 56
            },
            {
              "x": 677,
              "y": 50
            },
            {
              "x": 691,
              "y": 56
            },
            {
              "x": 842,
              "y": 64
            },
            {
              "x": 886,
              "y": 56
            },
            {
              "x": 900,
              "y": 56
            },
            {
              "x": 1013,
              "y": 66
            },
            {
              "x": 1027,
              "y": 66
            }
          ],
          "checkpoints": [
            {
              "x": 353,
              "y": 92
            },
            {
              "x": 940,
              "y": 68
            }
          ],
          "teleports": [],
          "powerUps": [
            {
              "x": 234,
              "y": 64,
              "kind": "speed"
            }
          ],
          "name": "Лесная тропа",
          "keys": [
            {
              "x": 508,
              "y": 51
            }
          ]
        },
        {
          "biome": "snow",
          "weather": "snow",
          "visualStyle": {
            "backdrop": "sky_day",
            "bgMotif": "mountains",
            "tileStyle": "ice",
            "propStyle": "crystals",
            "hazardStyle": "spikes"
          },
          "palette": {
            "sky": "#223A52",
            "ground": "#7DA7C4",
            "platform": "#A9CBE0",
            "accent": "#6EC1E4",
            "hazard": "#C9483B"
          },
          "width": 1223,
          "height": 144,
          "spawn": {
            "x": 16,
            "y": 90
          },
          "goal": {
            "x": 1189,
            "y": 102,
            "sprite": "chest"
          },
          "itemSprite": "crystal",
          "platforms": [
            {
              "x": 0,
              "y": 100,
              "w": 56,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 70,
              "y": 112,
              "w": 32,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 116,
              "y": 124,
              "w": 36,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 179,
              "y": 124,
              "w": 54,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 255,
              "y": 118,
              "w": 34,
              "h": 7,
              "kind": "ice"
            },
            {
              "x": 313,
              "y": 112,
              "w": 50,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 389,
              "y": 112,
              "w": 61,
              "h": 16,
              "kind": "ice"
            },
            {
              "x": 477,
              "y": 112,
              "w": 36,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 515,
              "y": 112,
              "w": 26,
              "h": 8,
              "kind": "bounce",
              "bounceForce": 215
            },
            {
              "x": 549,
              "y": 100,
              "w": 46,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 617,
              "y": 112,
              "w": 34,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 673,
              "y": 124,
              "w": 46,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 746,
              "y": 124,
              "w": 38,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 820,
              "y": 78,
              "w": 54,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 890,
              "y": 112,
              "w": 36,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 959,
              "y": 86,
              "w": 36,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 953,
              "y": 112,
              "w": 47,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 1064,
              "y": 112,
              "w": 51,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 1014,
              "y": 84,
              "w": 36,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 1135,
              "y": 112,
              "w": 76,
              "h": 16,
              "kind": "solid"
            }
          ],
          "enemies": [
            {
              "x": 337,
              "y": 104,
              "sprite": "snowman",
              "behavior": "jumper",
              "speed": 26,
              "range": 12,
              "stompable": true
            },
            {
              "x": 697,
              "y": 116,
              "sprite": "snowman",
              "behavior": "jumper",
              "speed": 26,
              "range": 14,
              "stompable": true
            }
          ],
          "coins": [
            {
              "x": 48,
              "y": 90
            },
            {
              "x": 86,
              "y": 102
            },
            {
              "x": 134,
              "y": 114
            },
            {
              "x": 231,
              "y": 106
            },
            {
              "x": 263,
              "y": 106
            },
            {
              "x": 273,
              "y": 100
            },
            {
              "x": 331,
              "y": 100
            },
            {
              "x": 572,
              "y": 90
            },
            {
              "x": 593,
              "y": 90
            },
            {
              "x": 637,
              "y": 90
            },
            {
              "x": 681,
              "y": 102
            },
            {
              "x": 764,
              "y": 114
            },
            {
              "x": 834,
              "y": 68
            },
            {
              "x": 848,
              "y": 68
            },
            {
              "x": 862,
              "y": 68
            },
            {
              "x": 967,
              "y": 76
            },
            {
              "x": 977,
              "y": 76
            },
            {
              "x": 987,
              "y": 76
            },
            {
              "x": 1024,
              "y": 74
            },
            {
              "x": 1040,
              "y": 74
            },
            {
              "x": 1155,
              "y": 102
            },
            {
              "x": 1169,
              "y": 102
            }
          ],
          "checkpoints": [
            {
              "x": 401,
              "y": 104
            }
          ],
          "teleports": [],
          "switches": [
            {
              "x": 981,
              "y": 104,
              "bridgeX": 1004,
              "bridgeY": 112,
              "bridgeW": 56,
              "color": "#6EC1E4"
            }
          ],
          "powerUps": [
            {
              "x": 436,
              "y": 98,
              "kind": "shield"
            }
          ],
          "windZones": [
            {
              "x": 784,
              "y": 66,
              "w": 34,
              "h": 72,
              "force": 250
            }
          ],
          "name": "Ледяной перевал"
        },
        {
          "biome": "castle",
          "weather": "rain",
          "visualStyle": {
            "backdrop": "sky_night",
            "bgMotif": "castle",
            "tileStyle": "stone",
            "propStyle": "torches",
            "hazardStyle": "spikes"
          },
          "palette": {
            "sky": "#1B2233",
            "ground": "#53586B",
            "platform": "#747B91",
            "accent": "#E3B341",
            "hazard": "#C9483B"
          },
          "width": 1149,
          "height": 144,
          "spawn": {
            "x": 18,
            "y": 114
          },
          "goal": {
            "x": 1115,
            "y": 114,
            "sprite": "trophy"
          },
          "itemSprite": "crown",
          "platforms": [
            {
              "x": 0,
              "y": 124,
              "w": 99,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 44,
              "y": 98,
              "w": 42,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 129,
              "y": 124,
              "w": 40,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 175,
              "y": 110,
              "w": 40,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 223,
              "y": 102,
              "w": 44,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 273,
              "y": 112,
              "w": 52,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 354,
              "y": 112,
              "w": 65,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 445,
              "y": 112,
              "w": 128,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 463,
              "y": 90,
              "w": 32,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 501,
              "y": 74,
              "w": 46,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 599,
              "y": 112,
              "w": 44,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 667,
              "y": 100,
              "w": 48,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 649,
              "y": 72,
              "w": 12,
              "h": 12,
              "kind": "mystery",
              "reward": "coin"
            },
            {
              "x": 685,
              "y": 72,
              "w": 12,
              "h": 12,
              "kind": "mystery",
              "reward": "coin"
            },
            {
              "x": 746,
              "y": 100,
              "w": 40,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 788,
              "y": 132,
              "w": 42,
              "h": 12,
              "kind": "hazard"
            },
            {
              "x": 796,
              "y": 96,
              "w": 26,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 832,
              "y": 100,
              "w": 28,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 862,
              "y": 132,
              "w": 44,
              "h": 12,
              "kind": "hazard"
            },
            {
              "x": 871,
              "y": 90,
              "w": 26,
              "h": 7,
              "kind": "moving",
              "moveAxis": "y",
              "moveRange": 14,
              "moveSpeed": 20
            },
            {
              "x": 908,
              "y": 112,
              "w": 44,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 979,
              "y": 124,
              "w": 158,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 997,
              "y": 96,
              "w": 38,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 1075,
              "y": 96,
              "w": 38,
              "h": 7,
              "kind": "solid"
            }
          ],
          "enemies": [
            {
              "x": 245,
              "y": 84,
              "sprite": "bat",
              "behavior": "flyer",
              "speed": 26,
              "range": 12,
              "stompable": true
            },
            {
              "x": 531,
              "y": 94,
              "sprite": "bat",
              "behavior": "flyer",
              "speed": 26,
              "range": 20,
              "stompable": true
            },
            {
              "x": 524,
              "y": 56,
              "sprite": "bat",
              "behavior": "flyer",
              "speed": 26,
              "range": 12,
              "stompable": true
            }
          ],
          "coins": [
            {
              "x": 42,
              "y": 114
            },
            {
              "x": 58,
              "y": 114
            },
            {
              "x": 54,
              "y": 88
            },
            {
              "x": 74,
              "y": 88
            },
            {
              "x": 195,
              "y": 100
            },
            {
              "x": 239,
              "y": 92
            },
            {
              "x": 253,
              "y": 92
            },
            {
              "x": 639,
              "y": 92
            },
            {
              "x": 675,
              "y": 90
            },
            {
              "x": 809,
              "y": 84
            },
            {
              "x": 884,
              "y": 78
            },
            {
              "x": 1016,
              "y": 86
            },
            {
              "x": 1094,
              "y": 86
            }
          ],
          "checkpoints": [
            {
              "x": 293,
              "y": 104
            },
            {
              "x": 846,
              "y": 92
            }
          ],
          "teleports": [],
          "powerUps": [
            {
              "x": 387,
              "y": 98,
              "kind": "shield"
            },
            {
              "x": 1005,
              "y": 110,
              "kind": "shield"
            }
          ],
          "boss": {
            "x": 1053,
            "y": 108,
            "sprite": "golem",
            "hp": 4,
            "pattern": "hop",
            "speed": 30,
            "range": 34
          },
          "name": "Башня замка",
          "keys": [
            {
              "x": 524,
              "y": 63
            }
          ]
        }
      ],
      "blueprint": {
        "mode": "platformer",
        "subgenre": "classic",
        "title": "Рыцарь Снежного Пика",
        "summary": "Пройди через туманный лес и ледяные склоны к башне замка.",
        "introLine": "Рыцарь спешит на вершину Снежного Пика за короной!",
        "victoryLine": "Корона возвращена! Замок снова в безопасности!",
        "genre": "Классика",
        "themeId": "detectives",
        "accentColor": "#6EC1E4",
        "coverArt": "castle",
        "controlsHint": "Стрелки — бег, A — прыжок, B — рывок",
        "difficulty": "normal",
        "seed": 20261,
        "palette": {
          "sky": "#1E2D45",
          "ground": "#4A6B5D",
          "platform": "#7C8FA6",
          "accent": "#6EC1E4",
          "hazard": "#C9483B"
        },
        "hero": {
          "name": "Рыцарь",
          "sprite": "knight",
          "color": "#E3B341",
          "speed": 78,
          "jumpForce": 158,
          "gravity": 325,
          "maxJumps": 2,
          "dashEnabled": true,
          "action": "dash",
          "hat": "crown",
          "accessory": "cape",
          "accessoryColor": "#6EC1E4"
        },
        "levels": [
          {
            "name": "Лесная тропа",
            "biome": "forest",
            "weather": "clouds",
            "visualStyle": {
              "backdrop": "sky_day",
              "bgMotif": "trees",
              "tileStyle": "grass",
              "propStyle": "flowers",
              "hazardStyle": "thorns"
            },
            "itemSprite": "coin",
            "enemySprite": "slime",
            "goalSprite": "flag",
            "powerUp": "speed",
            "blocks": [
              "start",
              "split_path",
              "key_high",
              "bounce",
              "stairs",
              "goal"
            ]
          },
          {
            "name": "Ледяной перевал",
            "biome": "snow",
            "weather": "snow",
            "visualStyle": {
              "backdrop": "sky_day",
              "bgMotif": "mountains",
              "tileStyle": "ice",
              "propStyle": "crystals",
              "hazardStyle": "spikes"
            },
            "palette": {
              "sky": "#223A52",
              "ground": "#7DA7C4",
              "platform": "#A9CBE0",
              "accent": "#6EC1E4",
              "hazard": "#C9483B"
            },
            "itemSprite": "crystal",
            "enemySprite": "snowman",
            "goalSprite": "chest",
            "powerUp": "shield",
            "blocks": [
              "start",
              "gap",
              "high_drop",
              "wind_geyser",
              "bridge_chasm",
              "goal"
            ]
          },
          {
            "name": "Башня замка",
            "biome": "castle",
            "weather": "rain",
            "visualStyle": {
              "backdrop": "sky_night",
              "bgMotif": "castle",
              "tileStyle": "stone",
              "propStyle": "torches",
              "hazardStyle": "spikes"
            },
            "palette": {
              "sky": "#1B2233",
              "ground": "#53586B",
              "platform": "#747B91",
              "accent": "#E3B341",
              "hazard": "#C9483B"
            },
            "itemSprite": "crown",
            "enemySprite": "bat",
            "goalSprite": "trophy",
            "powerUp": "shield",
            "bossSprite": "golem",
            "bossPattern": "hop",
            "bossHp": 4,
            "blocks": [
              "start",
              "stairs",
              "key_high",
              "mystery_boxes",
              "hazard_moving",
              "boss_goal"
            ]
          }
        ]
      }
    }
  },
  {
    "id": "sample-platformer-lava-bastion",
    "definition": {
      "mode": "platformer",
      "subgenre": "obby",
      "title": "Огненный Бастион",
      "summary": "Преодолей пустыню, орбиту и лавовые мосты над пропастью.",
      "introLine": "Отважный ниндзя штурмует Огненный Бастион!",
      "victoryLine": "Победа! Бастион покорён и звёзды спасены!",
      "genre": "Обби",
      "themeId": "space",
      "accentColor": "#F97316",
      "coverArt": "catPizza",
      "controlsHint": "Стрелки — бег, A — прыжок, B — выстрел звездой",
      "difficulty": "normal",
      "palette": {
        "sky": "#2D1E2F",
        "ground": "#8B5A3C",
        "platform": "#B57B52",
        "accent": "#F97316",
        "hazard": "#EF4444"
      },
      "hero": {
        "name": "Ниндзя",
        "sprite": "ninja",
        "color": "#334155",
        "speed": 82,
        "jumpForce": 158,
        "gravity": 325,
        "maxJumps": 2,
        "dashEnabled": true,
        "action": "shoot",
        "projectileKind": "star",
        "hat": "none",
        "accessory": "scarf",
        "accessoryColor": "#F97316"
      },
      "level": {
        "biome": "desert",
        "weather": "none",
        "visualStyle": {
          "backdrop": "sky_day",
          "bgMotif": "trees",
          "tileStyle": "sand",
          "propStyle": "crystals",
          "hazardStyle": "spikes"
        },
        "width": 984,
        "height": 144,
        "spawn": {
          "x": 18,
          "y": 114
        },
        "goal": {
          "x": 950,
          "y": 90,
          "sprite": "flag"
        },
        "itemSprite": "gem",
        "platforms": [
          {
            "x": 0,
            "y": 124,
            "w": 69,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 92,
            "y": 124,
            "w": 48,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 142,
            "y": 136,
            "w": 60,
            "h": 8,
            "kind": "hazard"
          },
          {
            "x": 204,
            "y": 124,
            "w": 50,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 154,
            "y": 96,
            "w": 36,
            "h": 7,
            "kind": "solid"
          },
          {
            "x": 279,
            "y": 124,
            "w": 61,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 360,
            "y": 124,
            "w": 34,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 408,
            "y": 102,
            "w": 34,
            "h": 7,
            "kind": "solid"
          },
          {
            "x": 454,
            "y": 124,
            "w": 36,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 502,
            "y": 124,
            "w": 46,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 568,
            "y": 124,
            "w": 45,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 637,
            "y": 112,
            "w": 48,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 619,
            "y": 84,
            "w": 12,
            "h": 12,
            "kind": "mystery",
            "reward": "coin"
          },
          {
            "x": 655,
            "y": 84,
            "w": 12,
            "h": 12,
            "kind": "mystery",
            "reward": "coin"
          },
          {
            "x": 713,
            "y": 86,
            "w": 36,
            "h": 7,
            "kind": "solid"
          },
          {
            "x": 707,
            "y": 112,
            "w": 44,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 774,
            "y": 106,
            "w": 28,
            "h": 7,
            "kind": "solid"
          },
          {
            "x": 822,
            "y": 100,
            "w": 53,
            "h": 16,
            "kind": "solid"
          },
          {
            "x": 896,
            "y": 100,
            "w": 76,
            "h": 16,
            "kind": "solid"
          }
        ],
        "enemies": [
          {
            "x": 472,
            "y": 116,
            "sprite": "spider",
            "behavior": "jumper",
            "speed": 26,
            "range": 12,
            "stompable": true
          },
          {
            "x": 846,
            "y": 92,
            "sprite": "spider",
            "behavior": "jumper",
            "speed": 26,
            "range": 12,
            "stompable": true
          }
        ],
        "coins": [
          {
            "x": 46,
            "y": 114
          },
          {
            "x": 60,
            "y": 114
          },
          {
            "x": 74,
            "y": 114
          },
          {
            "x": 164,
            "y": 86
          },
          {
            "x": 180,
            "y": 86
          },
          {
            "x": 392,
            "y": 92
          },
          {
            "x": 424,
            "y": 92
          },
          {
            "x": 472,
            "y": 114
          },
          {
            "x": 609,
            "y": 104
          },
          {
            "x": 645,
            "y": 102
          },
          {
            "x": 721,
            "y": 76
          },
          {
            "x": 731,
            "y": 76
          },
          {
            "x": 741,
            "y": 76
          },
          {
            "x": 749,
            "y": 76
          },
          {
            "x": 782,
            "y": 94
          },
          {
            "x": 792,
            "y": 88
          },
          {
            "x": 840,
            "y": 88
          },
          {
            "x": 916,
            "y": 90
          },
          {
            "x": 930,
            "y": 90
          }
        ],
        "checkpoints": [
          {
            "x": 291,
            "y": 116
          },
          {
            "x": 518,
            "y": 116
          }
        ],
        "teleports": [],
        "switches": [
          {
            "x": 120,
            "y": 116,
            "bridgeX": 144,
            "bridgeY": 124,
            "bridgeW": 56,
            "color": "#F97316"
          }
        ],
        "powerUps": [
          {
            "x": 326,
            "y": 110,
            "kind": "superJump"
          }
        ],
        "name": "Песчаные руины"
      },
      "levels": [
        {
          "biome": "desert",
          "weather": "none",
          "visualStyle": {
            "backdrop": "sky_day",
            "bgMotif": "trees",
            "tileStyle": "sand",
            "propStyle": "crystals",
            "hazardStyle": "spikes"
          },
          "width": 984,
          "height": 144,
          "spawn": {
            "x": 18,
            "y": 114
          },
          "goal": {
            "x": 950,
            "y": 90,
            "sprite": "flag"
          },
          "itemSprite": "gem",
          "platforms": [
            {
              "x": 0,
              "y": 124,
              "w": 69,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 92,
              "y": 124,
              "w": 48,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 142,
              "y": 136,
              "w": 60,
              "h": 8,
              "kind": "hazard"
            },
            {
              "x": 204,
              "y": 124,
              "w": 50,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 154,
              "y": 96,
              "w": 36,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 279,
              "y": 124,
              "w": 61,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 360,
              "y": 124,
              "w": 34,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 408,
              "y": 102,
              "w": 34,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 454,
              "y": 124,
              "w": 36,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 502,
              "y": 124,
              "w": 46,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 568,
              "y": 124,
              "w": 45,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 637,
              "y": 112,
              "w": 48,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 619,
              "y": 84,
              "w": 12,
              "h": 12,
              "kind": "mystery",
              "reward": "coin"
            },
            {
              "x": 655,
              "y": 84,
              "w": 12,
              "h": 12,
              "kind": "mystery",
              "reward": "coin"
            },
            {
              "x": 713,
              "y": 86,
              "w": 36,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 707,
              "y": 112,
              "w": 44,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 774,
              "y": 106,
              "w": 28,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 822,
              "y": 100,
              "w": 53,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 896,
              "y": 100,
              "w": 76,
              "h": 16,
              "kind": "solid"
            }
          ],
          "enemies": [
            {
              "x": 472,
              "y": 116,
              "sprite": "spider",
              "behavior": "jumper",
              "speed": 26,
              "range": 12,
              "stompable": true
            },
            {
              "x": 846,
              "y": 92,
              "sprite": "spider",
              "behavior": "jumper",
              "speed": 26,
              "range": 12,
              "stompable": true
            }
          ],
          "coins": [
            {
              "x": 46,
              "y": 114
            },
            {
              "x": 60,
              "y": 114
            },
            {
              "x": 74,
              "y": 114
            },
            {
              "x": 164,
              "y": 86
            },
            {
              "x": 180,
              "y": 86
            },
            {
              "x": 392,
              "y": 92
            },
            {
              "x": 424,
              "y": 92
            },
            {
              "x": 472,
              "y": 114
            },
            {
              "x": 609,
              "y": 104
            },
            {
              "x": 645,
              "y": 102
            },
            {
              "x": 721,
              "y": 76
            },
            {
              "x": 731,
              "y": 76
            },
            {
              "x": 741,
              "y": 76
            },
            {
              "x": 749,
              "y": 76
            },
            {
              "x": 782,
              "y": 94
            },
            {
              "x": 792,
              "y": 88
            },
            {
              "x": 840,
              "y": 88
            },
            {
              "x": 916,
              "y": 90
            },
            {
              "x": 930,
              "y": 90
            }
          ],
          "checkpoints": [
            {
              "x": 291,
              "y": 116
            },
            {
              "x": 518,
              "y": 116
            }
          ],
          "teleports": [],
          "switches": [
            {
              "x": 120,
              "y": 116,
              "bridgeX": 144,
              "bridgeY": 124,
              "bridgeW": 56,
              "color": "#F97316"
            }
          ],
          "powerUps": [
            {
              "x": 326,
              "y": 110,
              "kind": "superJump"
            }
          ],
          "name": "Песчаные руины"
        },
        {
          "biome": "space",
          "weather": "stars",
          "visualStyle": {
            "backdrop": "space",
            "bgMotif": "stars",
            "tileStyle": "metal",
            "propStyle": "monitors",
            "hazardStyle": "electric"
          },
          "palette": {
            "sky": "#0E1624",
            "ground": "#2E4057",
            "platform": "#4B647F",
            "accent": "#4ADE80",
            "hazard": "#EF4444"
          },
          "width": 1138,
          "height": 144,
          "spawn": {
            "x": 18,
            "y": 114
          },
          "goal": {
            "x": 1104,
            "y": 114,
            "sprite": "rocket"
          },
          "itemSprite": "star",
          "platforms": [
            {
              "x": 0,
              "y": 124,
              "w": 74,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 78,
              "y": 122,
              "w": 18,
              "h": 7,
              "kind": "bounce"
            },
            {
              "x": 120,
              "y": 100,
              "w": 24,
              "h": 7,
              "kind": "conveyor",
              "conveyorSpeed": 26
            },
            {
              "x": 167,
              "y": 112,
              "w": 20,
              "h": 7,
              "kind": "conveyor",
              "conveyorSpeed": 26
            },
            {
              "x": 207,
              "y": 124,
              "w": 20,
              "h": 7,
              "kind": "conveyor",
              "conveyorSpeed": 26
            },
            {
              "x": 253,
              "y": 112,
              "w": 20,
              "h": 7,
              "kind": "conveyor",
              "conveyorSpeed": 26
            },
            {
              "x": 298,
              "y": 112,
              "w": 56,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 382,
              "y": 112,
              "w": 54,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 460,
              "y": 112,
              "w": 68,
              "h": 16,
              "kind": "conveyor",
              "conveyorSpeed": 26
            },
            {
              "x": 552,
              "y": 124,
              "w": 52,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 632,
              "y": 124,
              "w": 36,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 708,
              "y": 90,
              "w": 38,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 768,
              "y": 76,
              "w": 46,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 836,
              "y": 124,
              "w": 38,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 901,
              "y": 124,
              "w": 128,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 919,
              "y": 102,
              "w": 32,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 957,
              "y": 86,
              "w": 46,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 1050,
              "y": 124,
              "w": 76,
              "h": 16,
              "kind": "solid"
            }
          ],
          "enemies": [
            {
              "x": 197,
              "y": 96,
              "sprite": "ufo",
              "behavior": "flyer",
              "speed": 28,
              "range": 16,
              "stompable": true
            },
            {
              "x": 494,
              "y": 94,
              "sprite": "ufo",
              "behavior": "flyer",
              "speed": 26,
              "range": 18,
              "stompable": true
            },
            {
              "x": 987,
              "y": 106,
              "sprite": "ufo",
              "behavior": "flyer",
              "speed": 26,
              "range": 20,
              "stompable": true
            },
            {
              "x": 980,
              "y": 68,
              "sprite": "ufo",
              "behavior": "flyer",
              "speed": 26,
              "range": 12,
              "stompable": true
            }
          ],
          "coins": [
            {
              "x": 40,
              "y": 114
            },
            {
              "x": 54,
              "y": 114
            },
            {
              "x": 88,
              "y": 98
            },
            {
              "x": 104,
              "y": 92
            },
            {
              "x": 132,
              "y": 90
            },
            {
              "x": 177,
              "y": 102
            },
            {
              "x": 217,
              "y": 114
            },
            {
              "x": 263,
              "y": 102
            },
            {
              "x": 340,
              "y": 102
            },
            {
              "x": 480,
              "y": 102
            },
            {
              "x": 504,
              "y": 102
            },
            {
              "x": 578,
              "y": 114
            },
            {
              "x": 686,
              "y": 112
            },
            {
              "x": 686,
              "y": 102
            },
            {
              "x": 686,
              "y": 86
            },
            {
              "x": 1070,
              "y": 114
            },
            {
              "x": 1084,
              "y": 114
            }
          ],
          "checkpoints": [
            {
              "x": 310,
              "y": 104
            }
          ],
          "teleports": [
            {
              "x": 416,
              "y": 102,
              "targetX": 564,
              "targetY": 112,
              "color": "#F97316"
            }
          ],
          "powerUps": [
            {
              "x": 791,
              "y": 62,
              "kind": "magnet"
            }
          ],
          "windZones": [
            {
              "x": 670,
              "y": 76,
              "w": 34,
              "h": 60,
              "force": 250
            }
          ],
          "name": "Орбитальный мост",
          "keys": [
            {
              "x": 980,
              "y": 75
            }
          ]
        },
        {
          "biome": "lava",
          "weather": "embers",
          "visualStyle": {
            "backdrop": "cave",
            "bgMotif": "volcano",
            "tileStyle": "dark_rock",
            "propStyle": "torches",
            "hazardStyle": "lava"
          },
          "palette": {
            "sky": "#231217",
            "ground": "#4A2C2A",
            "platform": "#6B3F3B",
            "accent": "#F97316",
            "hazard": "#EF4444"
          },
          "width": 1160,
          "height": 144,
          "spawn": {
            "x": 18,
            "y": 114
          },
          "goal": {
            "x": 1126,
            "y": 114,
            "sprite": "crown_gate"
          },
          "itemSprite": "crown",
          "platforms": [
            {
              "x": 0,
              "y": 124,
              "w": 66,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 70,
              "y": 122,
              "w": 18,
              "h": 7,
              "kind": "bounce"
            },
            {
              "x": 117,
              "y": 112,
              "w": 46,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 165,
              "y": 132,
              "w": 88,
              "h": 12,
              "kind": "hazard"
            },
            {
              "x": 171,
              "y": 108,
              "w": 28,
              "h": 7,
              "kind": "disappearing"
            },
            {
              "x": 225,
              "y": 104,
              "w": 24,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 255,
              "y": 100,
              "w": 46,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 330,
              "y": 100,
              "w": 57,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 412,
              "y": 100,
              "w": 50,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 464,
              "y": 136,
              "w": 60,
              "h": 8,
              "kind": "hazard"
            },
            {
              "x": 526,
              "y": 100,
              "w": 48,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 476,
              "y": 72,
              "w": 36,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 599,
              "y": 100,
              "w": 48,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 669,
              "y": 124,
              "w": 66,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 765,
              "y": 124,
              "w": 32,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 811,
              "y": 124,
              "w": 96,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 815,
              "y": 98,
              "w": 84,
              "h": 7,
              "kind": "disappearing"
            },
            {
              "x": 923,
              "y": 112,
              "w": 40,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 990,
              "y": 124,
              "w": 158,
              "h": 16,
              "kind": "solid"
            },
            {
              "x": 1008,
              "y": 96,
              "w": 38,
              "h": 7,
              "kind": "solid"
            },
            {
              "x": 1086,
              "y": 96,
              "w": 38,
              "h": 7,
              "kind": "solid"
            }
          ],
          "enemies": [
            {
              "x": 209,
              "y": 88,
              "sprite": "dragon",
              "behavior": "flyer",
              "speed": 28,
              "range": 16,
              "stompable": true
            },
            {
              "x": 703,
              "y": 106,
              "sprite": "dragon",
              "behavior": "flyer",
              "speed": 26,
              "range": 18,
              "stompable": true
            },
            {
              "x": 859,
              "y": 80,
              "sprite": "dragon",
              "behavior": "flyer",
              "speed": 26,
              "range": 22,
              "stompable": true
            }
          ],
          "coins": [
            {
              "x": 40,
              "y": 114
            },
            {
              "x": 54,
              "y": 114
            },
            {
              "x": 80,
              "y": 98
            },
            {
              "x": 96,
              "y": 92
            },
            {
              "x": 195,
              "y": 94
            },
            {
              "x": 237,
              "y": 92
            },
            {
              "x": 373,
              "y": 90
            },
            {
              "x": 486,
              "y": 62
            },
            {
              "x": 502,
              "y": 62
            },
            {
              "x": 623,
              "y": 90
            },
            {
              "x": 643,
              "y": 90
            },
            {
              "x": 664,
              "y": 94
            },
            {
              "x": 685,
              "y": 108
            },
            {
              "x": 835,
              "y": 114
            },
            {
              "x": 859,
              "y": 114
            },
            {
              "x": 883,
              "y": 114
            },
            {
              "x": 833,
              "y": 88
            },
            {
              "x": 857,
              "y": 88
            },
            {
              "x": 881,
              "y": 88
            },
            {
              "x": 1027,
              "y": 86
            },
            {
              "x": 1105,
              "y": 86
            }
          ],
          "checkpoints": [
            {
              "x": 135,
              "y": 104
            },
            {
              "x": 342,
              "y": 92
            }
          ],
          "teleports": [],
          "switches": [
            {
              "x": 440,
              "y": 92,
              "bridgeX": 466,
              "bridgeY": 100,
              "bridgeW": 56,
              "color": "#F97316"
            }
          ],
          "powerUps": [
            {
              "x": 149,
              "y": 98,
              "kind": "superJump"
            },
            {
              "x": 1016,
              "y": 110,
              "kind": "superJump"
            }
          ],
          "boss": {
            "x": 1064,
            "y": 108,
            "sprite": "dragon",
            "hp": 5,
            "pattern": "swoop",
            "speed": 30,
            "range": 34
          },
          "name": "Сердце вулкана"
        }
      ],
      "blueprint": {
        "mode": "platformer",
        "subgenre": "obby",
        "title": "Огненный Бастион",
        "summary": "Преодолей пустыню, орбиту и лавовые мосты над пропастью.",
        "introLine": "Отважный ниндзя штурмует Огненный Бастион!",
        "victoryLine": "Победа! Бастион покорён и звёзды спасены!",
        "genre": "Обби",
        "themeId": "space",
        "accentColor": "#F97316",
        "coverArt": "catPizza",
        "controlsHint": "Стрелки — бег, A — прыжок, B — выстрел звездой",
        "difficulty": "normal",
        "seed": 20262,
        "palette": {
          "sky": "#2D1E2F",
          "ground": "#8B5A3C",
          "platform": "#B57B52",
          "accent": "#F97316",
          "hazard": "#EF4444"
        },
        "hero": {
          "name": "Ниндзя",
          "sprite": "ninja",
          "color": "#334155",
          "speed": 82,
          "jumpForce": 158,
          "gravity": 325,
          "maxJumps": 2,
          "dashEnabled": true,
          "action": "shoot",
          "projectileKind": "star",
          "hat": "none",
          "accessory": "scarf",
          "accessoryColor": "#F97316"
        },
        "levels": [
          {
            "name": "Песчаные руины",
            "biome": "desert",
            "weather": "none",
            "visualStyle": {
              "backdrop": "sky_day",
              "bgMotif": "trees",
              "tileStyle": "sand",
              "propStyle": "crystals",
              "hazardStyle": "spikes"
            },
            "itemSprite": "gem",
            "enemySprite": "spider",
            "goalSprite": "flag",
            "powerUp": "superJump",
            "blocks": [
              "start",
              "bridge_chasm",
              "stairs",
              "mystery_boxes",
              "gap",
              "goal"
            ]
          },
          {
            "name": "Орбитальный мост",
            "biome": "space",
            "weather": "stars",
            "visualStyle": {
              "backdrop": "space",
              "bgMotif": "stars",
              "tileStyle": "metal",
              "propStyle": "monitors",
              "hazardStyle": "electric"
            },
            "palette": {
              "sky": "#0E1624",
              "ground": "#2E4057",
              "platform": "#4B647F",
              "accent": "#4ADE80",
              "hazard": "#EF4444"
            },
            "itemSprite": "star",
            "enemySprite": "ufo",
            "goalSprite": "rocket",
            "powerUp": "magnet",
            "blocks": [
              "start",
              "tiny_islands",
              "teleport_shortcut",
              "wind_geyser",
              "key_high",
              "goal"
            ]
          },
          {
            "name": "Сердце вулкана",
            "biome": "lava",
            "weather": "embers",
            "visualStyle": {
              "backdrop": "cave",
              "bgMotif": "volcano",
              "tileStyle": "dark_rock",
              "propStyle": "torches",
              "hazardStyle": "lava"
            },
            "palette": {
              "sky": "#231217",
              "ground": "#4A2C2A",
              "platform": "#6B3F3B",
              "accent": "#F97316",
              "hazard": "#EF4444"
            },
            "itemSprite": "crown",
            "enemySprite": "dragon",
            "goalSprite": "crown_gate",
            "powerUp": "superJump",
            "bossSprite": "dragon",
            "bossPattern": "swoop",
            "bossHp": 5,
            "blocks": [
              "start",
              "bridge_chasm",
              "hazard_moving",
              "high_drop",
              "split_path",
              "boss_goal"
            ]
          }
        ]
      }
    }
  },
  {
    "id": "sample-shooter-galaxy-shield",
    "definition": {
      "mode": "shooter",
      "subgenre": "classic",
      "title": "Галактический Щит",
      "summary": "Отражай волны космических дронов и победи корабль-босс.",
      "introLine": "Защити звёздную станцию от флота дронов!",
      "victoryLine": "Станция спасена! Галактика снова спокойна!",
      "genre": "Шутер",
      "themeId": "space",
      "accentColor": "#38BDF8",
      "coverArt": "tower",
      "controlsHint": "Влево/Вправо — манёвр, A — огонь, B — рывок",
      "difficulty": "normal",
      "palette": {
        "sky": "#0B1526",
        "ground": "#1E2D45",
        "platform": "#3B5570",
        "accent": "#38BDF8",
        "hazard": "#EF4444"
      },
      "hero": {
        "name": "Астронавт",
        "sprite": "astronaut",
        "color": "#E2E8F0",
        "speed": 90,
        "jumpForce": 150,
        "gravity": 320,
        "maxJumps": 1,
        "dashEnabled": true,
        "action": "shoot",
        "projectileKind": "laser",
        "hat": "helmet",
        "accessory": "cape",
        "accessoryColor": "#38BDF8"
      },
      "shooter": {
        "biome": "space",
        "weather": "stars",
        "projectileKind": "laser",
        "bulletSpeed": 70,
        "waves": [
          {
            "pattern": "wedge",
            "enemySprite": "ufo",
            "count": 5,
            "speed": 30,
            "fireRate": 0.35,
            "drop": "spread"
          },
          {
            "pattern": "diamond",
            "enemySprite": "meteor",
            "count": 5,
            "speed": 33,
            "fireRate": 0.3
          },
          {
            "pattern": "pincer",
            "enemySprite": "alien",
            "count": 6,
            "speed": 37,
            "fireRate": 0.4,
            "drop": "freeze"
          },
          {
            "pattern": "wall",
            "enemySprite": "ufo",
            "count": 6,
            "speed": 36,
            "fireRate": 0.42,
            "drop": "heart"
          },
          {
            "pattern": "dive",
            "enemySprite": "alien",
            "count": 6,
            "speed": 42,
            "fireRate": 0.48,
            "drop": "spread"
          }
        ],
        "boss": {
          "name": "Флагман",
          "sprite": "ufo",
          "hp": 15,
          "speed": 32,
          "fireRate": 0.9,
          "attackPattern": "spread"
        }
      },
      "shooterBlueprint": {
        "mode": "shooter",
        "title": "Галактический Щит",
        "summary": "Отражай волны космических дронов и победи корабль-босс.",
        "introLine": "Защити звёздную станцию от флота дронов!",
        "victoryLine": "Станция спасена! Галактика снова спокойна!",
        "genre": "Шутер",
        "themeId": "space",
        "accentColor": "#38BDF8",
        "coverArt": "tower",
        "controlsHint": "Влево/Вправо — манёвр, A — огонь, B — рывок",
        "difficulty": "normal",
        "seed": 30301,
        "palette": {
          "sky": "#0B1526",
          "ground": "#1E2D45",
          "platform": "#3B5570",
          "accent": "#38BDF8",
          "hazard": "#EF4444"
        },
        "hero": {
          "name": "Астронавт",
          "sprite": "astronaut",
          "color": "#E2E8F0",
          "speed": 90,
          "jumpForce": 150,
          "gravity": 320,
          "maxJumps": 1,
          "dashEnabled": true,
          "action": "shoot",
          "projectileKind": "laser",
          "hat": "helmet",
          "accessory": "cape",
          "accessoryColor": "#38BDF8"
        },
        "biome": "space",
        "weather": "stars",
        "projectileKind": "laser",
        "waves": [
          {
            "pattern": "wedge",
            "enemySprite": "ufo",
            "count": 5,
            "speed": 30,
            "fireRate": 0.35,
            "drop": "spread"
          },
          {
            "pattern": "diamond",
            "enemySprite": "meteor",
            "count": 5,
            "speed": 32,
            "fireRate": 0.3
          },
          {
            "pattern": "pincer",
            "enemySprite": "alien",
            "count": 6,
            "speed": 34,
            "fireRate": 0.4,
            "drop": "freeze"
          },
          {
            "pattern": "wall",
            "enemySprite": "ufo",
            "count": 6,
            "speed": 32,
            "fireRate": 0.42,
            "drop": "heart"
          },
          {
            "pattern": "dive",
            "enemySprite": "alien",
            "count": 6,
            "speed": 36,
            "fireRate": 0.48,
            "drop": "spread"
          }
        ],
        "boss": {
          "name": "Флагман",
          "sprite": "ufo",
          "hp": 15,
          "speed": 32,
          "fireRate": 0.9,
          "attackPattern": "spread"
        }
      }
    }
  },
  {
    "id": "sample-shooter-dragon-storm",
    "definition": {
      "mode": "shooter",
      "subgenre": "classic",
      "title": "Гроза Драконов",
      "summary": "Сражайся в небе над вулканом с роями крылатых стражей.",
      "introLine": "Маленький дракончик защищает огненную долину!",
      "victoryLine": "Небо очищено! Все враги отступили!",
      "genre": "Шутер",
      "themeId": "pirates",
      "accentColor": "#F59E0B",
      "coverArt": "dino",
      "controlsHint": "Влево/Вправо — манёвр, A — огонь, B — рывок",
      "difficulty": "normal",
      "palette": {
        "sky": "#2A151B",
        "ground": "#4B2624",
        "platform": "#703A32",
        "accent": "#F59E0B",
        "hazard": "#EF4444"
      },
      "hero": {
        "name": "Дракоша",
        "sprite": "dragon_kid",
        "color": "#E0523B",
        "speed": 88,
        "jumpForce": 150,
        "gravity": 320,
        "maxJumps": 1,
        "dashEnabled": true,
        "action": "shoot",
        "projectileKind": "fireball",
        "hat": "none",
        "accessory": "scarf",
        "accessoryColor": "#F59E0B"
      },
      "shooter": {
        "biome": "lava",
        "weather": "embers",
        "projectileKind": "fireball",
        "bulletSpeed": 70,
        "waves": [
          {
            "pattern": "wall",
            "enemySprite": "bat",
            "count": 5,
            "speed": 32,
            "fireRate": 0.34,
            "drop": "spread"
          },
          {
            "pattern": "sine",
            "enemySprite": "ghost",
            "count": 5,
            "speed": 35,
            "fireRate": 0.38
          },
          {
            "pattern": "pincer",
            "enemySprite": "bee",
            "count": 6,
            "speed": 39,
            "fireRate": 0.4,
            "drop": "freeze"
          },
          {
            "pattern": "wedge",
            "enemySprite": "meteor",
            "count": 6,
            "speed": 37,
            "fireRate": 0.42,
            "drop": "heart"
          },
          {
            "pattern": "dive",
            "enemySprite": "dragon",
            "count": 5,
            "speed": 44,
            "fireRate": 0.46,
            "drop": "spread"
          }
        ],
        "boss": {
          "name": "Пепельный Царь",
          "sprite": "dragon",
          "hp": 16,
          "speed": 34,
          "fireRate": 0.88,
          "attackPattern": "aimed"
        }
      },
      "shooterBlueprint": {
        "mode": "shooter",
        "title": "Гроза Драконов",
        "summary": "Сражайся в небе над вулканом с роями крылатых стражей.",
        "introLine": "Маленький дракончик защищает огненную долину!",
        "victoryLine": "Небо очищено! Все враги отступили!",
        "genre": "Шутер",
        "themeId": "pirates",
        "accentColor": "#F59E0B",
        "coverArt": "dino",
        "controlsHint": "Влево/Вправо — манёвр, A — огонь, B — рывок",
        "difficulty": "normal",
        "seed": 30302,
        "palette": {
          "sky": "#2A151B",
          "ground": "#4B2624",
          "platform": "#703A32",
          "accent": "#F59E0B",
          "hazard": "#EF4444"
        },
        "hero": {
          "name": "Дракоша",
          "sprite": "dragon_kid",
          "color": "#E0523B",
          "speed": 88,
          "jumpForce": 150,
          "gravity": 320,
          "maxJumps": 1,
          "dashEnabled": true,
          "action": "shoot",
          "projectileKind": "fireball",
          "hat": "none",
          "accessory": "scarf",
          "accessoryColor": "#F59E0B"
        },
        "biome": "lava",
        "weather": "embers",
        "projectileKind": "fireball",
        "waves": [
          {
            "pattern": "wall",
            "enemySprite": "bat",
            "count": 5,
            "speed": 32,
            "fireRate": 0.34,
            "drop": "spread"
          },
          {
            "pattern": "sine",
            "enemySprite": "ghost",
            "count": 5,
            "speed": 34,
            "fireRate": 0.38
          },
          {
            "pattern": "pincer",
            "enemySprite": "bee",
            "count": 6,
            "speed": 36,
            "fireRate": 0.4,
            "drop": "freeze"
          },
          {
            "pattern": "wedge",
            "enemySprite": "meteor",
            "count": 6,
            "speed": 33,
            "fireRate": 0.42,
            "drop": "heart"
          },
          {
            "pattern": "dive",
            "enemySprite": "dragon",
            "count": 5,
            "speed": 38,
            "fireRate": 0.46,
            "drop": "spread"
          }
        ],
        "boss": {
          "name": "Пепельный Царь",
          "sprite": "dragon",
          "hp": 16,
          "speed": 34,
          "fireRate": 0.88,
          "attackPattern": "aimed"
        }
      }
    }
  },
  {
    "id": "sample-puzzle-secret-library",
    "definition": {
      "mode": "puzzle",
      "subgenre": "classic",
      "title": "Секретная Библиотека",
      "summary": "Расставь древние книги на светящиеся плиты в залах замка.",
      "introLine": "Лисёнок разбирает тайный архив древнего замка!",
      "victoryLine": "Архив в порядке! Все книги на своих местах!",
      "genre": "Головоломка",
      "themeId": "detectives",
      "accentColor": "#E5B24C",
      "coverArt": null,
      "controlsHint": "Крестовина — шаг, A — подсказка, B — отмена",
      "difficulty": "normal",
      "palette": {
        "sky": "#3B2E26",
        "ground": "#6B4E38",
        "platform": "#8C684C",
        "accent": "#E5B24C",
        "hazard": "#C9483B"
      },
      "hero": {
        "name": "Лисёнок",
        "sprite": "fox",
        "color": "#E07A38",
        "speed": 76,
        "jumpForce": 150,
        "gravity": 320,
        "maxJumps": 1,
        "dashEnabled": false,
        "action": "dash",
        "hat": "none",
        "accessory": "glasses",
        "accessoryColor": "#E5B24C"
      },
      "puzzle": {
        "rooms": [
          {
            "name": "Зал чтения",
            "biome": "castle",
            "weather": "none",
            "visualStyle": {
              "backdrop": "indoor_wall",
              "bgMotif": "bookshelves",
              "tileStyle": "wood_desk",
              "propStyle": "books_chalk",
              "hazardStyle": "tacks"
            },
            "crateStyle": "book",
            "width": 10,
            "height": 7,
            "grid": [
              "##########",
              "#........#",
              "#........#",
              "#..#..#..#",
              "#........#",
              "#..T..T..#",
              "##########"
            ],
            "spawn": {
              "x": 4,
              "y": 1
            },
            "crates": [
              {
                "x": 4,
                "y": 3
              },
              {
                "x": 5,
                "y": 3
              }
            ],
            "parMoves": 15
          },
          {
            "name": "Ледяная галерея",
            "biome": "snow",
            "weather": "snow",
            "crateStyle": "book",
            "width": 10,
            "height": 7,
            "grid": [
              "##########",
              "#....T...#",
              "#...#I#..#",
              "#..TIII..#",
              "#....I...#",
              "#........#",
              "##########"
            ],
            "spawn": {
              "x": 8,
              "y": 3
            },
            "crates": [
              {
                "x": 7,
                "y": 3
              },
              {
                "x": 6,
                "y": 4
              }
            ],
            "parMoves": 14
          },
          {
            "name": "Ключевой зал",
            "biome": "castle",
            "weather": "none",
            "crateStyle": "book",
            "width": 10,
            "height": 7,
            "grid": [
              "##########",
              "#.....K..#",
              "#.TD..#..#",
              "#..#..#..#",
              "#..T.....#",
              "#........#",
              "##########"
            ],
            "spawn": {
              "x": 8,
              "y": 2
            },
            "crates": [
              {
                "x": 4,
                "y": 2
              },
              {
                "x": 5,
                "y": 4
              }
            ],
            "parMoves": 15
          },
          {
            "name": "Тайный архив",
            "biome": "castle",
            "weather": "none",
            "crateStyle": "book",
            "width": 10,
            "height": 7,
            "grid": [
              "##########",
              "#........#",
              "#...T....#",
              "#..#..T..#",
              "#........#",
              "#........#",
              "##########"
            ],
            "spawn": {
              "x": 2,
              "y": 2
            },
            "crates": [
              {
                "x": 4,
                "y": 3
              },
              {
                "x": 5,
                "y": 4
              }
            ],
            "parMoves": 10
          }
        ]
      },
      "puzzleBlueprint": {
        "mode": "puzzle",
        "title": "Секретная Библиотека",
        "summary": "Расставь древние книги на светящиеся плиты в залах замка.",
        "introLine": "Лисёнок разбирает тайный архив древнего замка!",
        "victoryLine": "Архив в порядке! Все книги на своих местах!",
        "genre": "Головоломка",
        "themeId": "detectives",
        "accentColor": "#E5B24C",
        "coverArt": null,
        "controlsHint": "Крестовина — шаг, A — подсказка, B — отмена",
        "difficulty": "normal",
        "seed": 40401,
        "palette": {
          "sky": "#3B2E26",
          "ground": "#6B4E38",
          "platform": "#8C684C",
          "accent": "#E5B24C",
          "hazard": "#C9483B"
        },
        "hero": {
          "name": "Лисёнок",
          "sprite": "fox",
          "color": "#E07A38",
          "speed": 76,
          "jumpForce": 150,
          "gravity": 320,
          "maxJumps": 1,
          "dashEnabled": false,
          "action": "dash",
          "hat": "none",
          "accessory": "glasses",
          "accessoryColor": "#E5B24C"
        },
        "crateStyle": "book",
        "rooms": [
          {
            "name": "Зал чтения",
            "biome": "castle",
            "weather": "none",
            "visualStyle": {
              "backdrop": "indoor_wall",
              "bgMotif": "bookshelves",
              "tileStyle": "wood_desk",
              "propStyle": "books_chalk",
              "hazardStyle": "tacks"
            },
            "gridSize": "10x7",
            "crateCount": 2,
            "mechanics": []
          },
          {
            "name": "Ледяная галерея",
            "biome": "snow",
            "weather": "snow",
            "gridSize": "10x7",
            "crateCount": 2,
            "mechanics": [
              "ice"
            ]
          },
          {
            "name": "Ключевой зал",
            "biome": "castle",
            "weather": "none",
            "gridSize": "10x7",
            "crateCount": 2,
            "mechanics": [
              "key_door"
            ]
          },
          {
            "name": "Тайный архив",
            "biome": "castle",
            "weather": "none",
            "gridSize": "12x8",
            "crateCount": 3,
            "mechanics": [
              "cracked"
            ]
          }
        ]
      }
    }
  },
  {
    "id": "sample-puzzle-crystal-lab",
    "definition": {
      "mode": "puzzle",
      "subgenre": "classic",
      "title": "Кристальная Лаборатория",
      "summary": "Подключи энергокристаллы к плитам в отсеках станции.",
      "introLine": "Робот запускает кристаллы в старой лаборатории!",
      "victoryLine": "Энергия восстановлена! Станция снова светится!",
      "genre": "Головоломка",
      "themeId": "space",
      "accentColor": "#38BDF8",
      "coverArt": null,
      "controlsHint": "Крестовина — шаг, A — подсказка, B — отмена",
      "difficulty": "normal",
      "palette": {
        "sky": "#142233",
        "ground": "#2E435A",
        "platform": "#496682",
        "accent": "#38BDF8",
        "hazard": "#EF4444"
      },
      "hero": {
        "name": "Робот",
        "sprite": "robot",
        "color": "#94A3B8",
        "speed": 76,
        "jumpForce": 150,
        "gravity": 320,
        "maxJumps": 1,
        "dashEnabled": false,
        "action": "dash",
        "hat": "none",
        "accessory": "backpack",
        "accessoryColor": "#38BDF8"
      },
      "puzzle": {
        "rooms": [
          {
            "name": "Главный отсек",
            "biome": "space",
            "weather": "none",
            "visualStyle": {
              "backdrop": "indoor_wall",
              "bgMotif": "lab_monitors",
              "tileStyle": "metal",
              "propStyle": "monitors",
              "hazardStyle": "electric"
            },
            "crateStyle": "crystal",
            "width": 10,
            "height": 7,
            "grid": [
              "##########",
              "#........#",
              "#...T....#",
              "#..#..T..#",
              "#........#",
              "#........#",
              "##########"
            ],
            "spawn": {
              "x": 2,
              "y": 2
            },
            "crates": [
              {
                "x": 4,
                "y": 3
              },
              {
                "x": 5,
                "y": 4
              }
            ],
            "parMoves": 10
          },
          {
            "name": "Криокамера",
            "biome": "snow",
            "weather": "snow",
            "crateStyle": "crystal",
            "width": 10,
            "height": 7,
            "grid": [
              "##########",
              "#........#",
              "#...I....#",
              "#..IIIT..#",
              "#..#I#...#",
              "#...T....#",
              "##########"
            ],
            "spawn": {
              "x": 1,
              "y": 3
            },
            "crates": [
              {
                "x": 2,
                "y": 3
              },
              {
                "x": 3,
                "y": 2
              }
            ],
            "parMoves": 14
          },
          {
            "name": "Шлюз доступа",
            "biome": "space",
            "weather": "none",
            "crateStyle": "crystal",
            "width": 10,
            "height": 7,
            "grid": [
              "##########",
              "#...#T...#",
              "#...#....#",
              "#..T#.#..#",
              "#...D.K..#",
              "#........#",
              "##########"
            ],
            "spawn": {
              "x": 8,
              "y": 4
            },
            "crates": [
              {
                "x": 5,
                "y": 3
              },
              {
                "x": 3,
                "y": 2
              }
            ],
            "parMoves": 15
          },
          {
            "name": "Ядро реактора",
            "biome": "lava",
            "weather": "embers",
            "crateStyle": "crystal",
            "width": 10,
            "height": 7,
            "grid": [
              "##########",
              "#........#",
              "#...T....#",
              "#..#..T..#",
              "#........#",
              "#........#",
              "##########"
            ],
            "spawn": {
              "x": 2,
              "y": 2
            },
            "crates": [
              {
                "x": 4,
                "y": 3
              },
              {
                "x": 5,
                "y": 4
              }
            ],
            "parMoves": 10
          }
        ]
      },
      "puzzleBlueprint": {
        "mode": "puzzle",
        "title": "Кристальная Лаборатория",
        "summary": "Подключи энергокристаллы к плитам в отсеках станции.",
        "introLine": "Робот запускает кристаллы в старой лаборатории!",
        "victoryLine": "Энергия восстановлена! Станция снова светится!",
        "genre": "Головоломка",
        "themeId": "space",
        "accentColor": "#38BDF8",
        "coverArt": null,
        "controlsHint": "Крестовина — шаг, A — подсказка, B — отмена",
        "difficulty": "normal",
        "seed": 40402,
        "palette": {
          "sky": "#142233",
          "ground": "#2E435A",
          "platform": "#496682",
          "accent": "#38BDF8",
          "hazard": "#EF4444"
        },
        "hero": {
          "name": "Робот",
          "sprite": "robot",
          "color": "#94A3B8",
          "speed": 76,
          "jumpForce": 150,
          "gravity": 320,
          "maxJumps": 1,
          "dashEnabled": false,
          "action": "dash",
          "hat": "none",
          "accessory": "backpack",
          "accessoryColor": "#38BDF8"
        },
        "crateStyle": "crystal",
        "rooms": [
          {
            "name": "Главный отсек",
            "biome": "space",
            "weather": "none",
            "visualStyle": {
              "backdrop": "indoor_wall",
              "bgMotif": "lab_monitors",
              "tileStyle": "metal",
              "propStyle": "monitors",
              "hazardStyle": "electric"
            },
            "gridSize": "10x7",
            "crateCount": 2,
            "mechanics": []
          },
          {
            "name": "Криокамера",
            "biome": "snow",
            "weather": "snow",
            "gridSize": "10x7",
            "crateCount": 2,
            "mechanics": [
              "ice"
            ]
          },
          {
            "name": "Шлюз доступа",
            "biome": "space",
            "weather": "none",
            "gridSize": "10x7",
            "crateCount": 2,
            "mechanics": [
              "key_door"
            ]
          },
          {
            "name": "Ядро реактора",
            "biome": "lava",
            "weather": "embers",
            "gridSize": "12x8",
            "crateCount": 3,
            "mechanics": [
              "cracked"
            ]
          }
        ]
      }
    }
  }
];

export const SAMPLE_GAMES: GameDefinition[] = SAMPLE_GAME_ENTRIES.map(
  (entry) => entry.definition
);
