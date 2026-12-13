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

export const editableLabValues: EditableLabValue[] = labResults.map(({ id, name, value, unit, range }) => ({ id, name, value, unit, referenceRange: range }))

export const trendData = [
  { date: 'Jan 12', haemoglobin: 11.2, glucose: 102, platelets: 232000, cholesterol: 190 },
  { date: 'Mar 08', haemoglobin: 10.9, glucose: 98, platelets: 241000, cholesterol: 184 },
  { date: 'Jun 21', haemoglobin: 10.5, glucose: 95, platelets: 250000, cholesterol: 178 },
]

export const reportHistory = [
  { id: 'jun', label: 'Routine panel · 21 Jun 2024', meta: '5 parameters · Demo data', date: '21 Jun 2024' },
  { id: 'mar', label: 'Routine panel · 08 Mar 2024', meta: '5 parameters · Demo data', date: '08 Mar 2024' },
  { id: 'jan', label: 'Routine panel · 12 Jan 2024', meta: '5 parameters · Demo data', date: '12 Jan 2024' },
]

export type GlossaryEntry = {
  term: string
  category: string
  definition: string
  simple: string
  purpose: string
  related: string[]
}

export const glossaryEntries: GlossaryEntry[] = [
  { term: 'Haemoglobin', category: 'Blood count', definition: 'A protein in red blood cells that binds oxygen.', simple: 'It carries oxygen from your lungs to the rest of your body.', purpose: 'Measured to understand oxygen-carrying capacity as part of a blood count.', related: ['RBC', 'MCV', 'MCH'] },
  { term: 'RBC', category: 'Blood count', definition: 'Red blood cell count.', simple: 'The number of red blood cells in a volume of blood.', purpose: 'Used with haemoglobin and red-cell indices to describe the red blood cell profile.', related: ['Haemoglobin', 'MCV', 'MCH'] },
  { term: 'WBC', category: 'Blood count', definition: 'White blood cell count.', simple: 'The number of white blood cells in a volume of blood.', purpose: 'Used to review immune-cell levels in a blood sample.', related: ['Platelets'] },
  { term: 'Platelets', category: 'Blood count', definition: 'Small blood components involved in clot formation.', simple: 'They help your blood form a plug after an injury.', purpose: 'Measured as part of a complete blood count.', related: ['WBC', 'Haemoglobin'] },
  { term: 'Glucose', category: 'Metabolic', definition: 'A sugar in the blood used as a source of energy.', simple: 'It is one of the main fuels your cells use.', purpose: 'Measured to review blood sugar at a particular time.', related: ['HDL', 'LDL'] },
  { term: 'Cholesterol', category: 'Metabolic', definition: 'A waxy substance transported in the blood.', simple: 'Your body needs some cholesterol, and the body moves it around in particles called lipoproteins.', purpose: 'Reviewed as part of lipid testing.', related: ['HDL', 'LDL'] },
  { term: 'Creatinine', category: 'Kidney', definition: 'A waste product produced by normal muscle activity.', simple: 'The kidneys help remove it from the blood.', purpose: 'Used with other information to review kidney function.', related: ['Urea'] },
  { term: 'Urea', category: 'Kidney', definition: 'A waste product formed when the body breaks down protein.', simple: 'The kidneys help remove it into urine.', purpose: 'Measured as one part of kidney and metabolic testing.', related: ['Creatinine'] },
  { term: 'TSH', category: 'Hormones', definition: 'Thyroid-stimulating hormone.', simple: 'A signal from the brain that helps regulate thyroid activity.', purpose: 'Used with thyroid hormones to review thyroid function.', related: ['Glucose'] },
  { term: 'MCV', category: 'Blood count', definition: 'Mean corpuscular volume.', simple: 'The average size of a red blood cell.', purpose: 'Helps describe the red blood cell pattern alongside haemoglobin and MCH.', related: ['Haemoglobin', 'RBC', 'MCH'] },
  { term: 'MCH', category: 'Blood count', definition: 'Mean corpuscular haemoglobin.', simple: 'The average amount of haemoglobin in a red blood cell.', purpose: 'Helps describe haemoglobin content within red blood cells.', related: ['Haemoglobin', 'RBC', 'MCV'] },
  { term: 'HDL', category: 'Metabolic', definition: 'High-density lipoprotein.', simple: 'A particle that carries cholesterol through the blood.', purpose: 'Included in a lipid profile with other cholesterol measures.', related: ['LDL', 'Cholesterol'] },
  { term: 'LDL', category: 'Metabolic', definition: 'Low-density lipoprotein.', simple: 'A particle that carries cholesterol through the blood.', purpose: 'Included in a lipid profile with HDL and total cholesterol.', related: ['HDL', 'Cholesterol'] },
]

export const relationshipNodes = [
  { id: 'haemoglobin', label: 'Haemoglobin', short: 'Hb', x: 50, y: 18, color: 'blue', description: 'Oxygen-carrying protein in red blood cells.', relationship: 'Acts as the anchor value. RBC, MCV, and MCH add context about how many red cells are present, their size, and their haemoglobin content.' },
  { id: 'rbc', label: 'RBC count', short: 'RBC', x: 20, y: 58, color: 'teal', description: 'The number of red blood cells in a blood sample.', relationship: 'Read with haemoglobin to understand the red-cell picture, rather than as a standalone answer.' },
  { id: 'mcv', label: 'MCV', short: 'MCV', x: 50, y: 78, color: 'amber', description: 'The average size of a red blood cell.', relationship: 'Adds size context to the red-cell group and is often read with haemoglobin and MCH.' },
  { id: 'mch', label: 'MCH', short: 'MCH', x: 80, y: 58, color: 'violet', description: 'The average amount of haemoglobin in a red blood cell.', relationship: 'Adds haemoglobin-per-cell context to the group and is often read with MCV.' },
]


export type DemoUser = {
  id: string
  name: string
  role: string
  email: string
  labResults: LabResult[]
  trendData: typeof trendData
  reportHistory: typeof reportHistory
}

const raviLabResults: LabResult[] = labResults.map((result, index) => {
  const values = ['13.1', '88', '198,000', '9,200', '204']
  const numericValue = numericLabValue(values[index]) ?? result.numericValue
  const range = result.range
  return { ...result, value: values[index], numericValue, status: getLabStatus(values[index], range), interpretation: `This demo value is compared with the supplied reference range of ${range}. A clinician considers it alongside symptoms, history, and related results.` }
})

const raviTrendData = [
  { date: 'Jan 12', haemoglobin: 12.4, glucose: 91, platelets: 210000, cholesterol: 196 },
  { date: 'Mar 08', haemoglobin: 12.8, glucose: 89, platelets: 204000, cholesterol: 201 },
  { date: 'Jun 21', haemoglobin: 13.1, glucose: 88, platelets: 198000, cholesterol: 204 },
]

const raviReportHistory = [
  { id: 'ravi-jun', label: 'Wellness panel · 21 Jun 2024', meta: '5 parameters · Demo data', date: '21 Jun 2024' },
  { id: 'ravi-mar', label: 'Wellness panel · 08 Mar 2024', meta: '5 parameters · Demo data', date: '08 Mar 2024' },
  { id: 'ravi-jan', label: 'Wellness panel · 12 Jan 2024', meta: '5 parameters · Demo data', date: '12 Jan 2024' },
]

export const demoUsers: DemoUser[] = [
  { id: 'ananya', name: 'Ananya Rao', role: 'Health literacy explorer', email: 'ananya@example.com', labResults, trendData, reportHistory },
  { id: 'ravi', name: 'Ravi Kumar', role: 'Wellness demo profile', email: 'ravi@example.com', labResults: raviLabResults, trendData: raviTrendData, reportHistory: raviReportHistory },
]

export function getDemoUser(id: string | null | undefined): DemoUser {
  return demoUsers.find(user => user.id === id) ?? demoUsers[0]
}

export const doctorQuestions = [
  'Could we review this result with the rest of the report and my health history?',
  'Does the supplied reference range fit the laboratory and test conditions used here?',
  'Should we discuss a repeat test or any related parameters?',
]

export const faqs = [
  { q: 'Is HealthDecode a diagnostic tool?', a: 'No. HealthDecode is an educational interface for understanding terms and the reference ranges supplied by a laboratory report. Clinical decisions belong with a qualified healthcare professional.' },
  { q: 'Does it store my medical reports?', a: 'This prototype does not upload, parse, or securely store personal medical reports. Its report flow uses demonstration data so you can explore the experience.' },
  { q: 'Why can reference ranges vary?', a: 'Laboratories can use different methods, equipment, units, and population references. The displayed comparison is always tied to the range supplied by that report.' },
  { q: 'Can I use this without a report?', a: 'Yes. The glossary and sample report let you explore the interface without adding a personal file.' },
]

export const demoAnswers: Record<string, string> = {
  'What is haemoglobin?': 'Haemoglobin is a protein in red blood cells. It binds oxygen in the lungs and carries it to the rest of the body. In this demo, the sample report shows 10.5 g/dL against a supplied range of 12–16 g/dL.',
  'Why is this value marked low?': 'The sample haemoglobin value is marked below range because 10.5 is lower than the supplied reference interval of 12–16 g/dL. A clinician uses symptoms, history, and related results to interpret what it means for you.',
  'What is the difference between HDL and LDL?': 'HDL and LDL are both particles that transport cholesterol in the blood. They are different measures within a lipid profile, so they are usually read together with total cholesterol and your wider health context.',
  'What is the relationship between RBC and MCV?': 'RBC counts the number of red blood cells. MCV describes their average size. Reading those values with haemoglobin and MCH gives a fuller description of the red-cell group.',
}
