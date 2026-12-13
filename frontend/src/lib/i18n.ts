// Kannada and Hindi text for report explanations and the glossary.
// Test names, numbers, units and ranges stay as printed on the report;
// everything explaining them is shown in the chosen language.
import type { LabLanguage } from '../data/sampleData'
import type { BackendResult, GlossaryTest, GlossaryText } from './api'
import { rangeText, formatNumber } from './reports'

export type TranslatedLanguage = Exclude<LabLanguage, 'English'>
export const LANG_CODE: Record<TranslatedLanguage, 'kn' | 'hi'> = { Kannada: 'kn', Hindi: 'hi' }

type Labels = {
  measures: string; result: string; purpose: string; ifLow: string; ifHigh: string; typicalRange: string; adults: string; male: string; female: string
  rangeNote: string; inYourReports: string; notInReports: string; relatedTests: string; about: string
  status: { normal: string; low: string; high: string; unknown: string }
}

export const LABELS: Record<LabLanguage, Labels> = {
  English: {
    measures: 'What it measures', result: 'Your result in plain English', purpose: 'Why it is tested', ifLow: 'If it is low', ifHigh: 'If it is high',
    typicalRange: 'Typical adult range', adults: 'Adults', male: 'Male', female: 'Female',
    rangeNote: 'Laboratories use different ranges. Your report’s own range always takes priority.',
    inYourReports: 'In your reports', notInReports: 'Not found in your saved reports yet.', relatedTests: 'Related tests', about: 'About this comparison',
    status: { normal: 'Within range', low: 'Below range', high: 'Above range', unknown: 'Not compared' },
  },
  Kannada: {
    measures: 'ಇದು ಏನನ್ನು ಅಳೆಯುತ್ತದೆ', result: 'ನಿಮ್ಮ ಫಲಿತಾಂಶ ಸರಳ ಭಾಷೆಯಲ್ಲಿ', purpose: 'ಇದನ್ನು ಏಕೆ ಪರೀಕ್ಷಿಸಲಾಗುತ್ತದೆ', ifLow: 'ಕಡಿಮೆ ಇದ್ದರೆ', ifHigh: 'ಹೆಚ್ಚು ಇದ್ದರೆ',
    typicalRange: 'ವಯಸ್ಕರ ಸಾಮಾನ್ಯ ವ್ಯಾಪ್ತಿ', adults: 'ವಯಸ್ಕರು', male: 'ಪುರುಷರು', female: 'ಮಹಿಳೆಯರು',
    rangeNote: 'ಪ್ರಯೋಗಾಲಯಗಳು ಬೇರೆ ಬೇರೆ ವ್ಯಾಪ್ತಿಗಳನ್ನು ಬಳಸುತ್ತವೆ. ನಿಮ್ಮ ವರದಿಯಲ್ಲಿರುವ ವ್ಯಾಪ್ತಿಗೆ ಯಾವಾಗಲೂ ಆದ್ಯತೆ.',
    inYourReports: 'ನಿಮ್ಮ ವರದಿಗಳಲ್ಲಿ', notInReports: 'ನಿಮ್ಮ ಉಳಿಸಿದ ವರದಿಗಳಲ್ಲಿ ಇದು ಇನ್ನೂ ಇಲ್ಲ.', relatedTests: 'ಸಂಬಂಧಿತ ಪರೀಕ್ಷೆಗಳು', about: 'ಈ ಹೋಲಿಕೆಯ ಬಗ್ಗೆ',
    status: { normal: 'ವ್ಯಾಪ್ತಿಯೊಳಗೆ', low: 'ವ್ಯಾಪ್ತಿಗಿಂತ ಕಡಿಮೆ', high: 'ವ್ಯಾಪ್ತಿಗಿಂತ ಹೆಚ್ಚು', unknown: 'ಹೋಲಿಸಲಾಗಿಲ್ಲ' },
  },
  Hindi: {
    measures: 'यह क्या मापता है', result: 'आपका परिणाम आसान भाषा में', purpose: 'इसकी जाँच क्यों होती है', ifLow: 'अगर यह कम हो', ifHigh: 'अगर यह ज़्यादा हो',
    typicalRange: 'वयस्कों की सामान्य सीमा', adults: 'वयस्क', male: 'पुरुष', female: 'महिला',
    rangeNote: 'लैब अलग-अलग सीमाएँ इस्तेमाल करती हैं। आपकी रिपोर्ट में छपी सीमा को हमेशा प्राथमिकता दें।',
    inYourReports: 'आपकी रिपोर्टों में', notInReports: 'यह अभी आपकी सहेजी गई रिपोर्टों में नहीं है।', relatedTests: 'संबंधित जाँचें', about: 'इस तुलना के बारे में',
    status: { normal: 'सीमा के भीतर', low: 'सीमा से कम', high: 'सीमा से अधिक', unknown: 'तुलना नहीं हुई' },
  },
}

type Templates = {
  valueWithRange: (v: string, range: string) => string
  value: (v: string) => string
  normal: string; low: string; high: string
  outsideTail: string
  noRange: string
  askDoctor: string
  purpose: (name: string, category: string) => string
  rangeFromReport: string; rangeDefault: string; rangeNone: string
  unknownMeasures: (name: string) => string; unknownPurpose: string; notInGlossary: string
}

const T: Record<TranslatedLanguage, Templates> = {
  Kannada: {
    valueWithRange: (v, r) => `ನಿಮ್ಮ ಮೌಲ್ಯ ${v} ಆಗಿದೆ ಮತ್ತು ಉಲ್ಲೇಖ ವ್ಯಾಪ್ತಿ ${r} ಆಗಿದೆ.`,
    value: v => `ನಿಮ್ಮ ಮೌಲ್ಯ ${v} ಆಗಿದೆ.`,
    normal: 'ಇದು ಉಲ್ಲೇಖ ವ್ಯಾಪ್ತಿಯ ಒಳಗಿದೆ.',
    low: 'ಇದು ಉಲ್ಲೇಖ ವ್ಯಾಪ್ತಿಗಿಂತ ಕಡಿಮೆ ಇದೆ.',
    high: 'ಇದು ಉಲ್ಲೇಖ ವ್ಯಾಪ್ತಿಗಿಂತ ಹೆಚ್ಚು ಇದೆ.',
    outsideTail: 'ವ್ಯಾಪ್ತಿಯ ಹೊರಗಿನ ಫಲಿತಾಂಶವು ರೋಗನಿರ್ಣಯವಲ್ಲ; ದೈನಂದಿನ ಅನೇಕ ಅಂಶಗಳು ಇದರ ಮೇಲೆ ಪರಿಣಾಮ ಬೀರಬಹುದು. ದಯವಿಟ್ಟು ನಿಮ್ಮ ವೈದ್ಯರೊಂದಿಗೆ ಚರ್ಚಿಸಿ.',
    noRange: 'ಯಾವುದೇ ಉಲ್ಲೇಖ ವ್ಯಾಪ್ತಿ ಲಭ್ಯವಿಲ್ಲದ ಕಾರಣ ಈ ಮೌಲ್ಯವನ್ನು ಹೋಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.',
    askDoctor: 'ಇದರ ಅರ್ಥವೇನು ಎಂದು ನಿಮ್ಮ ವೈದ್ಯರನ್ನು ಕೇಳಿ.',
    purpose: (n, c) => `${n} ಅನ್ನು ಸಾಮಾನ್ಯವಾಗಿ ${c} ಪರೀಕ್ಷೆಗಳ ಭಾಗವಾಗಿ ಪರಿಶೀಲಿಸಲಾಗುತ್ತದೆ.`,
    rangeFromReport: 'ತೋರಿಸಿರುವ ವ್ಯಾಪ್ತಿ ನಿಮ್ಮ ವರದಿಯಲ್ಲಿ ಮುದ್ರಿತವಾಗಿರುವುದು.',
    rangeDefault: 'ನಿಮ್ಮ ವರದಿಯಲ್ಲಿ ವ್ಯಾಪ್ತಿ ಮುದ್ರಿತವಾಗಿರಲಿಲ್ಲ, ಆದ್ದರಿಂದ HealthDecode ವಯಸ್ಕರ ಸಾಮಾನ್ಯ ವ್ಯಾಪ್ತಿಯನ್ನು ಬಳಸಿದೆ. ನಿಮ್ಮ ಪ್ರಯೋಗಾಲಯದ ವ್ಯಾಪ್ತಿ ಬೇರೆಯಾಗಿರಬಹುದು.',
    rangeNone: 'ಯಾವುದೇ ಉಲ್ಲೇಖ ವ್ಯಾಪ್ತಿ ಲಭ್ಯವಿರಲಿಲ್ಲ, ಆದ್ದರಿಂದ ಈ ಮೌಲ್ಯವನ್ನು ಹೋಲಿಸಲಾಗಿಲ್ಲ.',
    unknownMeasures: n => `${n} ನಿಮ್ಮ ಪ್ರಯೋಗಾಲಯ ವರದಿಯಲ್ಲಿರುವ ಒಂದು ಮೌಲ್ಯ.`,
    unknownPurpose: 'ಈ ಮೌಲ್ಯವನ್ನು ಸಂಪೂರ್ಣ ವರದಿ ಮತ್ತು ನಿಮ್ಮ ಆರೋಗ್ಯ ಇತಿಹಾಸದೊಂದಿಗೆ ಚರ್ಚಿಸಬಹುದು.',
    notInGlossary: 'ಈ ಪರೀಕ್ಷೆ HealthDecode ಗ್ಲಾಸರಿಯಲ್ಲಿ ಇಲ್ಲ, ಆದ್ದರಿಂದ ವಿವರವಾದ ವಿವರಣೆ ಲಭ್ಯವಿಲ್ಲ.',
  },
  Hindi: {
    valueWithRange: (v, r) => `आपका मान ${v} है और संदर्भ सीमा ${r} है।`,
    value: v => `आपका मान ${v} है।`,
    normal: 'यह संदर्भ सीमा के भीतर है।',
    low: 'यह संदर्भ सीमा से कम है।',
    high: 'यह संदर्भ सीमा से अधिक है।',
    outsideTail: 'सीमा से बाहर का परिणाम कोई निदान नहीं है; रोज़मर्रा की कई बातें इस पर असर डाल सकती हैं। कृपया अपने डॉक्टर से इस पर बात करें।',
    noRange: 'कोई संदर्भ सीमा उपलब्ध नहीं थी, इसलिए इस मान की तुलना नहीं की जा सकी।',
    askDoctor: 'अपने डॉक्टर से पूछें कि आपके लिए इसका क्या मतलब है।',
    purpose: (n, c) => `${n} की जाँच आमतौर पर ${c} जाँचों के हिस्से के रूप में की जाती है।`,
    rangeFromReport: 'दिखाई गई सीमा वही है जो आपकी रिपोर्ट में छपी है।',
    rangeDefault: 'आपकी रिपोर्ट में सीमा नहीं छपी थी, इसलिए HealthDecode ने वयस्कों की सामान्य सीमा इस्तेमाल की। आपकी लैब की सीमा अलग हो सकती है।',
    rangeNone: 'कोई संदर्भ सीमा उपलब्ध नहीं थी, इसलिए इस मान की तुलना नहीं की गई।',
    unknownMeasures: n => `${n} आपकी लैब रिपोर्ट का एक मान है।`,
    unknownPurpose: 'इस मान पर पूरी रिपोर्ट और आपके स्वास्थ्य इतिहास के साथ बात की जा सकती है।',
    notInGlossary: 'यह जाँच HealthDecode शब्दकोश में नहीं है, इसलिए विस्तृत व्याख्या उपलब्ध नहीं है।',
  },
}

export function glossaryText(info: GlossaryTest | undefined, language: LabLanguage): GlossaryText | null {
  if (!info || language === 'English') return null
  return info.translations?.[LANG_CODE[language]] ?? null
}

export type LocalizedResult = { name?: string; measures: string; simple: string; purpose: string; interpretation: string; notice?: string }

/** Builds the explanation for one result in Kannada or Hindi. */
export function localizeResult(r: BackendResult, info: GlossaryTest | undefined, language: TranslatedLanguage): LocalizedResult {
  const t = T[language]
  const text = info?.translations?.[LANG_CODE[language]]
  const unit = r.unit ? ` ${r.unit}` : ''
  const value = `${formatNumber(r.value)}${unit}`
  const range = rangeText(r.ref_low, r.ref_high) || r.reference_range || ''
  const status = String(r.status).toLowerCase()

  const parts: string[] = []
  if (status === 'unknown' || !range) {
    parts.push(t.value(value), t.noRange, t.askDoctor)
  } else {
    parts.push(t.valueWithRange(value, `${range}${unit}`))
    if (status === 'low') parts.push(t.low, text?.low ?? '', t.outsideTail)
    else if (status === 'high') parts.push(t.high, text?.high ?? '', t.outsideTail)
    else parts.push(t.normal)
    if (!text && status !== 'normal') parts.push(t.askDoctor)
  }

  const rangeOrigin = r.ref_source === 'report' ? t.rangeFromReport : r.ref_source === 'default' ? t.rangeDefault : t.rangeNone
  return {
    name: text?.name,
    measures: text?.what ?? t.unknownMeasures(r.name),
    simple: parts.filter(Boolean).join(' '),
    purpose: text ? [t.purpose(text.name, text.category), text.note ?? ''].filter(Boolean).join(' ') : t.unknownPurpose,
    notice: text ? undefined : t.notInGlossary,
    interpretation: rangeOrigin,
  }
}
