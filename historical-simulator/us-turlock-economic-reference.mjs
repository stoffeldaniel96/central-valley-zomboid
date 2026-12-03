// Versioned offline transcription of official historical reference tables.
// These are statistical controls, never generated personal financial records.
const reference = {
  "format": "historical-economic-reference",
  "version": 1,
  "id": "us-turlock-reference-1993-2023",
  "sources": {
    "cpi": {
      "agency": "US Bureau of Labor Statistics",
      "url": "https://www.bls.gov/cpi/tables/supplemental-files/historical-cpi-u-202312.pdf",
      "series": "CPI-U all items US city average, 1982-84=100, annual averages",
      "vintage": "December 2023 release",
      "scope": "national",
      "scale": "index thousandths; published annual-average percent change in tenths of a percent"
    },
    "prices": {
      "agency": "US Bureau of Labor Statistics",
      "url": "https://www.bls.gov/spotlight/2013/statistics/",
      "series": "Average price in January, selected items, 1993–2013",
      "scope": "national",
      "vintage": "2013",
      "scale": "nominal USD cents per specified retail unit"
    },
    "census": {
      "agency": "US Census Bureau",
      "url": "https://www.stancog.org/DocumentCenter/View/163/2000-Census-Turlock-PDF",
      "series": "Census 2000 DP-1, DP-3, DP-4",
      "scope": "Turlock city, California (place 80812, state 06)",
      "vintage": "Census 2000",
      "notes": "DP-1 enumeration; DP-3 and DP-4 sample estimates. Income reference 1999, housing 2000."
    }
  },
  "cpi": [
    [
      1992,
      140300,
      30
    ],
    [
      1993,
      144500,
      30
    ],
    [
      1994,
      148200,
      26
    ],
    [
      1995,
      152400,
      28
    ],
    [
      1996,
      156900,
      30
    ],
    [
      1997,
      160500,
      23
    ],
    [
      1998,
      163000,
      16
    ],
    [
      1999,
      166600,
      22
    ],
    [
      2000,
      172200,
      34
    ],
    [
      2001,
      177100,
      28
    ],
    [
      2002,
      179900,
      16
    ],
    [
      2003,
      184000,
      23
    ],
    [
      2004,
      188900,
      27
    ],
    [
      2005,
      195300,
      34
    ],
    [
      2006,
      201600,
      32
    ],
    [
      2007,
      207342,
      28
    ],
    [
      2008,
      215303,
      38
    ],
    [
      2009,
      214537,
      -4
    ],
    [
      2010,
      218056,
      16
    ],
    [
      2011,
      224939,
      32
    ],
    [
      2012,
      229594,
      21
    ],
    [
      2013,
      232957,
      15
    ],
    [
      2014,
      236736,
      16
    ],
    [
      2015,
      237017,
      1
    ],
    [
      2016,
      240007,
      13
    ],
    [
      2017,
      245120,
      21
    ],
    [
      2018,
      251107,
      24
    ],
    [
      2019,
      255657,
      18
    ],
    [
      2020,
      258811,
      12
    ],
    [
      2021,
      270970,
      47
    ],
    [
      2022,
      292655,
      80
    ],
    [
      2023,
      304702,
      41
    ]
  ],
  "priceItems": [
    {
      "id": "gasoline",
      "unit": "gallon"
    },
    {
      "id": "white-bread",
      "unit": "pound"
    },
    {
      "id": "eggs-grade-a",
      "unit": "dozen"
    },
    {
      "id": "orange-juice-frozen",
      "unit": "16-oz"
    },
    {
      "id": "whole-milk",
      "unit": "gallon"
    }
  ],
  "januaryPrices": [
    [
      1993,
      118,
      75,
      90,
      168,
      null
    ],
    [
      1994,
      111,
      77,
      92,
      167,
      null
    ],
    [
      1995,
      119,
      77,
      88,
      158,
      null
    ],
    [
      1996,
      119,
      86,
      116,
      158,
      255
    ],
    [
      1997,
      132,
      86,
      115,
      174,
      268
    ],
    [
      1998,
      119,
      86,
      112,
      160,
      263
    ],
    [
      1999,
      103,
      87,
      105,
      175,
      294
    ],
    [
      2000,
      136,
      91,
      98,
      182,
      279
    ],
    [
      2001,
      153,
      98,
      101,
      186,
      285
    ],
    [
      2002,
      121,
      100,
      97,
      188,
      281
    ],
    [
      2003,
      156,
      104,
      118,
      185,
      269
    ],
    [
      2004,
      164,
      95,
      157,
      196,
      288
    ],
    [
      2005,
      187,
      100,
      121,
      187,
      330
    ],
    [
      2006,
      236,
      105,
      145,
      185,
      320
    ],
    [
      2007,
      232,
      115,
      155,
      231,
      307
    ],
    [
      2008,
      310,
      128,
      218,
      254,
      387
    ],
    [
      2009,
      184,
      138,
      185,
      257,
      358
    ],
    [
      2010,
      278,
      136,
      179,
      250,
      324
    ],
    [
      2011,
      314,
      140,
      181,
      246,
      330
    ],
    [
      2012,
      345,
      142,
      194,
      275,
      358
    ],
    [
      2013,
      341,
      142,
      193,
      251,
      353
    ]
  ],
  "census": {
    "region": "turlock",
    "referenceDate": "2000-04-01",
    "population": 55810,
    "adults": 39154,
    "householdPopulation": 53730,
    "groupQuarters": 2080,
    "households": 18408,
    "housingUnits": 19095,
    "ownerOccupied": 10275,
    "renterOccupied": 8133,
    "familyHouseholds": 13434,
    "onePersonHouseholds": 3911,
    "income": {
      "year": 1999,
      "households": 18385,
      "medianUSD": 39050,
      "bands": [
        {
          "lowerUSD": null,
          "upperExclusiveUSD": 10000,
          "count": 2036
        },
        {
          "lowerUSD": 10000,
          "upperExclusiveUSD": 15000,
          "count": 1370
        },
        {
          "lowerUSD": 15000,
          "upperExclusiveUSD": 25000,
          "count": 2662
        },
        {
          "lowerUSD": 25000,
          "upperExclusiveUSD": 35000,
          "count": 2163
        },
        {
          "lowerUSD": 35000,
          "upperExclusiveUSD": 50000,
          "count": 3106
        },
        {
          "lowerUSD": 50000,
          "upperExclusiveUSD": 75000,
          "count": 3709
        },
        {
          "lowerUSD": 75000,
          "upperExclusiveUSD": 100000,
          "count": 1833
        },
        {
          "lowerUSD": 100000,
          "upperExclusiveUSD": 150000,
          "count": 1030
        },
        {
          "lowerUSD": 150000,
          "upperExclusiveUSD": 200000,
          "count": 203
        },
        {
          "lowerUSD": 200000,
          "upperExclusiveUSD": null,
          "count": 273
        }
      ]
    },
    "rent": {
      "year": 2000,
      "specifiedRenterUnits": 8104,
      "medianGrossUSD": 590
    },
    "employment": {
      "year": 2000,
      "civilianLaborForce": 24552,
      "employed": 22284,
      "unemployed": 2268
    }
  }
};
export {reference};
