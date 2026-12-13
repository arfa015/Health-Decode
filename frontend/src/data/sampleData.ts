export type FamilyProfile = 'Self' | 'Mother' | 'Father' | 'Family'
export type LabLanguage = 'English' | 'Kannada' | 'Hindi'

export type LabStatus = 'Within range' | 'Below range' | 'Above range' | 'Range Not Listed' | 'Within Lab Range' | 'Below Lab Range' | 'Above Lab Range'

export type EditableLabValue = {
  id: string
  name: string
  value: string
  unit: string
  referenceRange: string
}

export function numericLabValue(value: string): number | null {
  const parsed = Number(value.replace(/,/g, '').trim())
  return Number.isFinite(parsed) ? parsed : null
}

export function getLabStatus(value: string, referenceRange: string): LabStatus {
  const numeric = numericLabValue(value)
  const range = referenceRange.trim()
  if (numeric === null || !range || /not listed|unknown|n\/a/i.test(range)) return 'Range Not Listed'
  const numbers = range.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? []
  if (!numbers.length) return 'Range Not Listed'
  if (/^\s*[<≤]/.test(range)) return numeric <= numbers[0] ? 'Within range' : 'Above range'
  if (/^\s*[>≥]/.test(range)) return numeric >= numbers[0] ? 'Within range' : 'Below range'
  const [min, max = numbers[0]] = numbers
  if (numeric < min) return 'Below range'
  if (numeric > max) return 'Above range'
  return 'Within range'
}

export type LabResult = {
  id: string
  name: string
  value: string
  numericValue: number
  unit: string
  range: string
  status: LabStatus
  testType: string
  measures: string
  simple: string
  purpose: string
  interpretation: string
  bodySystem?: string
  previousValue?: number
  previousDate?: string
  explanationTranslations?: { Kannada: string; Hindi: string }
  localized?: Partial<Record<'Kannada' | 'Hindi', { name?: string; measures: string; simple: string; purpose: string; interpretation: string; notice?: string }>>
}

export const labResults: LabResult[] = [
  {
    id: 'haemoglobin', name: 'Haemoglobin', value: '10.5', numericValue: 10.5, unit: 'g/dL', range: '12–16', status: 'Below range', testType: 'Blood count',
    measures: 'The amount of haemoglobin, the protein that carries oxygen in red blood cells.',
    simple: 'Haemoglobin helps move oxygen around your body. Your displayed value is below the range supplied by this report.',
    purpose: 'It is commonly measured as part of a complete blood count to review oxygen-carrying capacity.',
    interpretation: 'This result is below the supplied reference range. A clinician interprets it with your symptoms, history, and related blood-count results.', bodySystem: 'Blood & Oxygen', previousValue: 10.9, previousDate: '08 Mar 2024', explanationTranslations: { Kannada: 'ಹೀಮೋಗ್ಲೋಬಿನ್ ದೇಹದಲ್ಲಿ ಆಮ್ಲಜನಕ ಸಾಗಿಸಲು ಸಹಾಯ ಮಾಡುತ್ತದೆ.', Hindi: 'हीमोग्लोबिन शरीर में ऑक्सीजन ले जाने में मदद करता है।' }
  },
  {
    id: 'glucose', name: 'Glucose', value: '95', numericValue: 95, unit: 'mg/dL', range: '70–100', status: 'Within range', testType: 'Metabolic',
    measures: 'The amount of glucose, a primary source of energy, in the blood at the time of testing.',
    simple: 'Glucose is a type of sugar your cells use for energy. This value sits inside the supplied range.',
    purpose: 'It is used to review blood sugar at a specific point in time and may be part of routine metabolic testing.',
    interpretation: 'This result falls within the supplied reference range. Timing, fasting status, and the laboratory range all matter.', bodySystem: 'Metabolism', previousValue: 98, previousDate: '08 Mar 2024', explanationTranslations: { Kannada: 'ಗ್ಲೂಕೋಸ್ ಕೋಶಗಳಿಗೆ ಶಕ್ತಿಯನ್ನು ನೀಡುತ್ತದೆ.', Hindi: 'ग्लूकोज़ कोशिकाओं को ऊर्जा देता है।' }
  },
  {
    id: 'platelets', name: 'Platelets', value: '250,000', numericValue: 250000, unit: '/µL', range: '150,000–450,000', status: 'Within range', testType: 'Blood count',
    measures: 'Small blood components that help the body form clots after an injury.',
    simple: 'Platelets help stop bleeding. This displayed value is inside the supplied range.',
    purpose: 'It is measured as part of a complete blood count and in situations where clotting or bleeding is being reviewed.',
    interpretation: 'This result falls within the supplied reference range. It is one part of understanding the blood count.', bodySystem: 'Blood & Oxygen', previousValue: 241000, previousDate: '08 Mar 2024', explanationTranslations: { Kannada: 'ಪ್ಲೇಟ್‌ಲೆಟ್‌ಗಳು ರಕ್ತಸ್ರಾವ ನಿಲ್ಲಿಸಲು ಸಹಾಯ ಮಾಡುತ್ತವೆ.', Hindi: 'प्लेटलेट्स रक्तस्राव रोकने में मदद करते हैं।' }
  },
  {
    id: 'wbc', name: 'WBC', value: '7,500', numericValue: 7500, unit: '/µL', range: '4,000–11,000', status: 'Within range', testType: 'Blood count',
    measures: 'The number of white blood cells, which are part of the immune system.',
    simple: 'White blood cells help your body respond to infections and other immune signals. This value is inside the supplied range.',
    purpose: 'It is commonly measured to review immune-cell levels and as part of a complete blood count.',
    interpretation: 'This result falls within the supplied reference range. The result is interpreted alongside symptoms and other values.', bodySystem: 'Blood & Oxygen', previousValue: 7500, previousDate: '08 Mar 2024', explanationTranslations: { Kannada: 'ಬಿಳಿ ರಕ್ತಕಣಗಳು ರೋಗನಿರೋಧಕ ಪ್ರತಿಕ್ರಿಯೆಯಲ್ಲಿ ಸಹಾಯ ಮಾಡುತ್ತವೆ.', Hindi: 'श्वेत रक्त कोशिकाएँ प्रतिरक्षा प्रतिक्रिया में मदद करती हैं।' }
  },
  {
    id: 'cholesterol', name: 'Cholesterol', value: '178', numericValue: 178, unit: 'mg/dL', range: '120–200', status: 'Within range', testType: 'Metabolic',
    measures: 'A waxy substance transported through the blood in particles called lipoproteins.',
    simple: 'Cholesterol is one part of a lipid profile. This displayed value sits inside the supplied range.',
    purpose: 'It is reviewed with HDL, LDL, and other context as part of lipid testing.',
    interpretation: 'This result falls within the supplied reference range for this sample report. The wider lipid profile provides more context.', bodySystem: 'Heart & Lipids', previousValue: 184, previousDate: '08 Mar 2024', explanationTranslations: { Kannada: 'ಕೊಲೆಸ್ಟ್ರಾಲ್ ಲಿಪಿಡ್ ಪ್ರೊಫೈಲ್‌ನ ಒಂದು ಭಾಗವಾಗಿದೆ.', Hindi: 'कोलेस्ट्रॉल लिपिड प्रोफ़ाइल का एक हिस्सा है।' }
  },
]

export const relationshipNodes = [
  { id: 'haemoglobin', label: 'Haemoglobin', short: 'Hb', x: 50, y: 18, color: 'blue', description: 'Oxygen-carrying protein in red blood cells.', relationship: 'Acts as the anchor value. RBC, MCV, and MCH add context about how many red cells are present, their size, and their haemoglobin content.' },
  { id: 'rbc', label: 'RBC count', short: 'RBC', x: 20, y: 58, color: 'teal', description: 'The number of red blood cells in a blood sample.', relationship: 'Read with haemoglobin to understand the red-cell picture, rather than as a standalone answer.' },
  { id: 'mcv', label: 'MCV', short: 'MCV', x: 50, y: 78, color: 'amber', description: 'The average size of a red blood cell.', relationship: 'Adds size context to the red-cell group and is often read with haemoglobin and MCH.' },
  { id: 'mch', label: 'MCH', short: 'MCH', x: 80, y: 58, color: 'violet', description: 'The average amount of haemoglobin in a red blood cell.', relationship: 'Adds haemoglobin-per-cell context to the group and is often read with MCV.' },
]


export const doctorQuestions = [
  'Could we review this result with the rest of the report and my health history?',
  'Does the supplied reference range fit the laboratory and test conditions used here?',
  'Should we discuss a repeat test or any related parameters?',
]

export const faqs = [
  { q: 'Is HealthDecode a diagnostic tool?', a: 'No. HealthDecode is an educational interface for understanding terms and the reference ranges supplied by a laboratory report. Clinical decisions belong with a qualified healthcare professional.' },
  { q: 'Does it store my medical reports?', a: 'Only the test values you review and save are stored in your account. The uploaded file itself is read to find the values and is not kept. You can delete any report, or your whole account, from Settings.' },
  { q: 'Why can reference ranges vary?', a: 'Laboratories can use different methods, equipment, units, and population references. The displayed comparison is always tied to the range supplied by that report.' },
  { q: 'Can I use this without a report?', a: 'Yes. You can type values in manually, load the sample values, or browse the medical glossary without uploading a file.' },
]
