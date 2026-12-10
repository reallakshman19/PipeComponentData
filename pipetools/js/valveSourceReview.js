// Exact raw alternate-source evidence from original CSVs. Never merged into dimensions/weights.
// Reproducibility verified by tests/pipespec-r05c-source.test.mjs.
export const valveSourceReviewEntries=[
  {
    "id": "VALVE|GATE|FLANGED|NPS22|CL300|RF",
    "nps": "22",
    "dn": "550",
    "classRating": "300",
    "metricSource": "docs/Pipedata/Database/Vlfl/VLV1300.csv",
    "metricRow": 21,
    "alternateSource": "docs/Pipedata/Database/Vlfl/VLV1_Imperial_300.csv",
    "alternateRow": 21,
    "reason": "Construction conflict: metric BW mass 1500 kg vs alternate 1650 kg; metric height 2200 mm vs alternate 92 in.",
    "fields": [
      {
        "header": "RF-F/F",
        "raw": "43",
        "column": 3,
        "metricCell": "N/A"
      },
      {
        "header": "RTJ F/F",
        "raw": "43.88",
        "column": 4,
        "metricCell": "N/A"
      },
      {
        "header": "RF/RTJ KG",
        "raw": "1950",
        "column": 11,
        "metricCell": "N/A"
      },
      {
        "header": "RTJ Add Len",
        "raw": "0.88",
        "column": 13,
        "metricCell": "N/A"
      },
      {
        "header": "gap",
        "raw": "0.25",
        "column": 14,
        "metricCell": "N/A"
      }
    ]
  },
  {
    "id": "VALVE|GATE|FLANGED|NPS0+1/2|CL1500|RF",
    "nps": "0+1/2",
    "dn": "15",
    "classRating": "1500",
    "metricSource": "docs/Pipedata/Database/Vlfl/VLV11500.csv",
    "metricRow": 3,
    "alternateSource": "docs/Pipedata/Database/Vlfl/VLV1_Imperial_1500.csv",
    "alternateRow": 3,
    "reason": "No positive RF, RTJ or BW face-to-face dimension in either source; construction unresolved.",
    "fields": [
      {
        "header": "Height-HW",
        "raw": "15.7",
        "column": 6,
        "metricCell": "N/A"
      },
      {
        "header": "Diam-HW",
        "raw": "5.9",
        "column": 7,
        "metricCell": "N/A"
      },
      {
        "header": "RF/RTJ KG",
        "raw": "21",
        "column": 11,
        "metricCell": "N/A"
      },
      {
        "header": "BW KG",
        "raw": "17",
        "column": 12,
        "metricCell": "N/A"
      },
      {
        "header": "gap",
        "raw": "0.16",
        "column": 14,
        "metricCell": "N/A"
      }
    ]
  },
  {
    "id": "VALVE|GATE|FLANGED|NPS0+3/4|CL1500|RF",
    "nps": "0+3/4",
    "dn": "20",
    "classRating": "1500",
    "metricSource": "docs/Pipedata/Database/Vlfl/VLV11500.csv",
    "metricRow": 4,
    "alternateSource": "docs/Pipedata/Database/Vlfl/VLV1_Imperial_1500.csv",
    "alternateRow": 4,
    "reason": "No positive RF, RTJ or BW face-to-face dimension in either source; construction unresolved.",
    "fields": [
      {
        "header": "Height-HW",
        "raw": "16.9",
        "column": 6,
        "metricCell": "N/A"
      },
      {
        "header": "Diam-HW",
        "raw": "6.9",
        "column": 7,
        "metricCell": "N/A"
      },
      {
        "header": "RF/RTJ KG",
        "raw": "30",
        "column": 11,
        "metricCell": "N/A"
      },
      {
        "header": "BW KG",
        "raw": "25",
        "column": 12,
        "metricCell": "N/A"
      },
      {
        "header": "gap",
        "raw": "0.16",
        "column": 14,
        "metricCell": "N/A"
      }
    ]
  },
  {
    "id": "VALVE|GATE|FLANGED|NPS22|CL1500|RF",
    "nps": "22",
    "dn": "550",
    "classRating": "1500",
    "metricSource": "docs/Pipedata/Database/Vlfl/VLV11500.csv",
    "metricRow": 21,
    "alternateSource": "docs/Pipedata/Database/Vlfl/VLV1_Imperial_1500.csv",
    "alternateRow": 21,
    "reason": "No positive RF, RTJ or BW face-to-face dimension in either source; construction unresolved.",
    "fields": [
      {
        "header": "Height-HW",
        "raw": "95.2",
        "column": 6,
        "metricCell": "N/A"
      },
      {
        "header": "Diam-HW",
        "raw": "22",
        "column": 7,
        "metricCell": "N/A"
      }
    ]
  }
];
const byId=new Map(valveSourceReviewEntries.map(e=>[e.id,e]));
export function valveSourceReview(row){
 const e=byId.get(row?.id);
 return e&&row.source===e.metricSource&&Number(row.sourceRowNumber)===e.metricRow&&String(row.nps)===e.nps&&String(row.dn)===e.dn&&String(row.classRating)===e.classRating?e:null;
}
