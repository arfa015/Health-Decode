"""Built-in knowledge about common lab tests.

IMPORTANT: these are typical adult reference ranges for EDUCATION only.
Laboratories use different ranges. If the uploaded report prints its own
range, the report's range is used instead of these defaults.

For every test:
  aliases : other names/spellings that appear on reports
  unit    : the unit the default range is written in
  units   : other units we can convert from  ->  multiply by factor to get `unit`
  ranges  : (low, high) per "general" / "male" / "female"; None = no limit on that side
"""

PER_UL_UNITS = {"/ul": 1, "/cumm": 1, "10^3/ul": 1000, "10^9/l": 1000, "lakhs/cumm": 100000}


def _t(name, category, unit, ranges, aliases, what, low, high, units=None, note=None):
    return {
        "name": name, "category": category, "unit": unit, "ranges": ranges,
        "aliases": aliases, "what": what, "low": low, "high": high,
        "units": {unit.lower(): 1, **(units or {})}, "note": note,
    }


TESTS = {
    # ---------------- Blood count ----------------
    "hemoglobin": _t(
        "Haemoglobin", "Blood count", "g/dL",
        {"general": (12.0, 17.0), "male": (13.0, 17.0), "female": (12.0, 15.5)},
        ["haemoglobin", "hemoglobin", "hb", "hgb"],
        "the protein in red blood cells that carries oxygen around your body",
        "Lower values are commonly seen with anaemia, for example from low iron, low vitamin B12 or folate, blood loss, or long-term illness. It can cause tiredness or breathlessness.",
        "Higher values can be linked to dehydration, smoking, living at high altitude, or conditions that make the body produce more red blood cells.",
        {"g/l": 0.1},
    ),
    "rbc": _t(
        "Red blood cell (RBC) count", "Blood count", "million/uL",
        {"general": (4.1, 5.9), "male": (4.5, 5.9), "female": (4.1, 5.1)},
        ["rbc count", "total rbc count", "red blood cell count", "red blood cells", "rbc", "erythrocytes"],
        "how many oxygen-carrying red cells are in a small sample of your blood",
        "A low count is often seen together with anaemia.",
        "A high count can be linked to dehydration, smoking, or high altitude.",
        {"million/cumm": 1, "10^12/l": 1, "10^6/ul": 1},
    ),
    "wbc": _t(
        "White blood cell (WBC) count", "Blood count", "/uL", {"general": (4000, 11000)},
        ["total leucocyte count", "total leukocyte count", "total wbc count", "wbc count",
         "white blood cell count", "white blood cells", "leucocytes", "leukocytes", "tlc", "wbc"],
        "the number of white blood cells, which are part of your immune system",
        "A low count can be seen with some viral infections, certain medicines, or bone-marrow or immune conditions.",
        "A high count is often seen when the body is fighting an infection or has inflammation; stress and some medicines can also raise it.",
        PER_UL_UNITS,
    ),
    "platelets": _t(
        "Platelet count", "Blood count", "/uL", {"general": (150000, 450000)},
        ["platelet count", "platelets", "plt"],
        "platelets are tiny cell fragments that help your blood clot",
        "Low platelets can be linked to some infections (such as dengue), medicines, or immune and bone-marrow conditions, and can make bruising or bleeding easier.",
        "High platelets can occur with inflammation, infection, iron deficiency, or after surgery.",
        PER_UL_UNITS,
    ),
    "hematocrit": _t(
        "Haematocrit (PCV)", "Blood count", "%",
        {"general": (36, 52), "male": (40, 52), "female": (36, 48)},
        ["packed cell volume", "haematocrit", "hematocrit", "hct", "pcv"],
        "the percentage of your blood that is made up of red blood cells",
        "Low values often go along with anaemia or blood loss.",
        "High values can be linked to dehydration or conditions with extra red blood cells.",
    ),
    "mcv": _t(
        "MCV (average red cell size)", "Blood count", "fL", {"general": (80, 100)},
        ["mean corpuscular volume", "mcv"],
        "the average size of your red blood cells",
        "Smaller cells are often seen with iron deficiency or some inherited blood traits.",
        "Larger cells are often seen with low vitamin B12 or folate, or with some liver and thyroid problems.",
    ),
    "mch": _t(
        "MCH (haemoglobin per red cell)", "Blood count", "pg", {"general": (27, 33)},
        ["mean corpuscular haemoglobin", "mean corpuscular hemoglobin", "mch"],
        "the average amount of haemoglobin inside each red blood cell",
        "Lower values often go along with iron deficiency.",
        "Higher values often go along with larger red cells, for example in low vitamin B12 or folate.",
    ),
    "mchc": _t(
        "MCHC (haemoglobin concentration)", "Blood count", "g/dL", {"general": (32, 36)},
        ["mean corpuscular haemoglobin concentration", "mean corpuscular hemoglobin concentration", "mchc"],
        "how concentrated the haemoglobin is inside your red blood cells",
        "Lower values often go along with iron deficiency.",
        "Higher values are less common and may need a closer look by a doctor.",
    ),
    "neutrophils": _t(
        "Neutrophils", "Blood count", "%", {"general": (40, 75)},
        ["neutrophils", "neutrophil", "polymorphs"],
        "the share of white cells that are neutrophils, your first line of defence against bacteria",
        "Lower values can be seen with some viral infections or medicines.",
        "Higher values are often seen with bacterial infections or inflammation.",
    ),
    "lymphocytes": _t(
        "Lymphocytes", "Blood count", "%", {"general": (20, 45)},
        ["lymphocytes", "lymphocyte"],
        "the share of white cells that are lymphocytes, which help fight viruses and build immunity",
        "Lower values can be seen with stress, some medicines, or immune conditions.",
        "Higher values are often seen with viral infections.",
    ),
    "esr": _t(
        "ESR (erythrocyte sedimentation rate)", "Blood count", "mm/hr",
        {"general": (0, 20), "male": (0, 15), "female": (0, 20)},
        ["erythrocyte sedimentation rate", "esr"],
        "how quickly red cells settle in a tube of blood, a general sign of inflammation",
        "A low value is usually not a concern on its own.",
        "A high value is non-specific: it can rise with infection, inflammation, anaemia, or pregnancy, so a doctor interprets it with other results.",
    ),
    # ---------------- Blood sugar ----------------
    "glucose": _t(
        "Glucose (fasting)", "Blood sugar", "mg/dL", {"general": (70, 99)},
        ["fasting blood sugar", "fasting plasma glucose", "fasting blood glucose", "fasting glucose",
         "glucose fasting", "blood sugar fasting", "blood glucose", "blood sugar", "glucose", "fbs", "fbg"],
        "the amount of sugar in your blood",
        "Low blood sugar can cause shakiness, sweating or confusion; it can result from skipped meals, certain medicines, or other conditions.",
        "Higher fasting values can point towards raised blood sugar, which doctors assess with repeat tests and other measures such as HbA1c.",
        {"mmol/l": 18.0},
        note="The default range assumes the sample was taken after fasting.",
    ),
    "glucose_pp": _t(
        "Glucose (after meal / random)", "Blood sugar", "mg/dL", {"general": (70, 140)},
        ["post prandial blood sugar", "postprandial blood sugar", "postprandial glucose", "post prandial glucose",
         "random blood sugar", "random blood glucose", "random glucose", "glucose pp", "ppbs", "rbs"],
        "your blood sugar after a meal or at a random time of day",
        "Low blood sugar can cause shakiness, sweating or confusion.",
        "Higher values after meals can point towards raised blood sugar, which doctors assess with repeat tests.",
        {"mmol/l": 18.0},
    ),
    "hba1c": _t(
        "HbA1c", "Blood sugar", "%", {"general": (4.0, 5.6)},
        ["glycated haemoglobin", "glycated hemoglobin", "glycosylated haemoglobin", "glycosylated hemoglobin",
         "glycohemoglobin", "hba1c", "a1c"],
        "your average blood sugar over roughly the last 2 to 3 months",
        "A low value is uncommon and is usually reviewed together with symptoms.",
        "Values above the usual range are used by doctors to assess blood sugar control over time.",
    ),
    # ---------------- Cholesterol ----------------
    "cholesterol": _t(
        "Total cholesterol", "Cholesterol", "mg/dL", {"general": (None, 200)},
        ["total cholesterol", "serum cholesterol", "cholesterol total", "cholesterol"],
        "the total amount of cholesterol, a fatty substance in your blood",
        "Low values are usually not a concern.",
        "Higher values are linked with a higher long-term risk to the heart and blood vessels; food, activity, weight and family history all play a part.",
        {"mmol/l": 38.67},
        note="Desirable level is below 200 mg/dL.",
    ),
    "ldl": _t(
        "LDL cholesterol", "Cholesterol", "mg/dL", {"general": (None, 100)},
        ["ldl cholesterol", "cholesterol ldl", "ldl-c", "low density lipoprotein", "ldl"],
        "often called 'bad' cholesterol because high levels can build up in artery walls",
        "Low values are usually fine.",
        "Higher values are linked with a higher long-term risk to the heart and blood vessels. Your doctor decides what target suits you.",
        {"mmol/l": 38.67},
        note="Optimal level is below 100 mg/dL; the target your doctor sets may differ.",
    ),
    "hdl": _t(
        "HDL cholesterol", "Cholesterol", "mg/dL",
        {"general": (40, None), "male": (40, None), "female": (50, None)},
        ["hdl cholesterol", "cholesterol hdl", "hdl-c", "high density lipoprotein", "hdl"],
        "often called 'good' cholesterol because it helps carry cholesterol away from your arteries",
        "Lower HDL is linked with a higher long-term heart risk. Regular activity and not smoking tend to raise it.",
        "Higher HDL is generally considered favourable.",
        {"mmol/l": 38.67},
    ),
    "triglycerides": _t(
        "Triglycerides", "Cholesterol", "mg/dL", {"general": (None, 150)},
        ["triglycerides", "triglyceride", "tg"],
        "a type of fat in your blood that comes from food and is made by the body",
        "Low values are usually not a concern.",
        "Higher values can be linked to diet, alcohol, excess weight, raised blood sugar, or inherited conditions. Very high levels need a doctor's attention.",
        {"mmol/l": 88.57},
    ),
    # ---------------- Kidney ----------------
    "creatinine": _t(
        "Creatinine", "Kidney", "mg/dL",
        {"general": (0.5, 1.3), "male": (0.7, 1.3), "female": (0.5, 1.1)},
        ["serum creatinine", "creatinine"],
        "a waste product from muscles that the kidneys filter out; it helps show how well the kidneys are working",
        "Low values can occur with low muscle mass and are usually not a concern.",
        "Higher values can mean the kidneys are filtering less effectively, but dehydration, intense exercise, or some medicines can also raise it.",
        {"umol/l": 0.01131},
    ),
    "urea": _t(
        "Blood urea", "Kidney", "mg/dL", {"general": (15, 40)},
        ["blood urea", "serum urea", "urea"],
        "a waste product made when the body breaks down protein, cleared by the kidneys",
        "Low values can be seen with a low-protein diet, pregnancy, or some liver conditions.",
        "Higher values can be linked to dehydration, a high-protein diet, or reduced kidney function.",
    ),
    "bun": _t(
        "Blood urea nitrogen (BUN)", "Kidney", "mg/dL", {"general": (7, 20)},
        ["blood urea nitrogen", "bun"],
        "the nitrogen part of urea, another way of checking kidney function",
        "Low values can be seen with a low-protein diet or overhydration.",
        "Higher values can be linked to dehydration or reduced kidney function.",
    ),
    "uric_acid": _t(
        "Uric acid", "Kidney", "mg/dL",
        {"general": (2.4, 7.2), "male": (3.4, 7.0), "female": (2.4, 6.0)},
        ["serum uric acid", "uric acid"],
        "a substance made when the body breaks down purines found in some foods and body cells",
        "Low values are usually not a concern.",
        "Higher values can be linked to diet, alcohol, some medicines, or kidney function, and can lead to gout in some people.",
        {"umol/l": 0.0168},
    ),
    # ---------------- Liver ----------------
    "alt": _t(
        "ALT (SGPT)", "Liver", "U/L", {"general": (7, 55)},
        ["alanine aminotransferase", "alanine transaminase", "sgpt", "alt"],
        "an enzyme found mainly in the liver; it leaks into the blood when liver cells are irritated",
        "Low values are usually not a concern.",
        "Higher values can be linked to fatty liver, alcohol, some medicines, viral hepatitis, or muscle injury.",
        {"iu/l": 1},
    ),
    "ast": _t(
        "AST (SGOT)", "Liver", "U/L", {"general": (8, 48)},
        ["aspartate aminotransferase", "aspartate transaminase", "sgot", "ast"],
        "an enzyme found in the liver, muscles and heart",
        "Low values are usually not a concern.",
        "Higher values can be linked to liver irritation, alcohol, some medicines, or muscle injury.",
        {"iu/l": 1},
    ),
    "alp": _t(
        "Alkaline phosphatase (ALP)", "Liver", "U/L", {"general": (44, 147)},
        ["alkaline phosphatase", "alp"],
        "an enzyme found in the liver and bones",
        "Low values are uncommon and are usually reviewed with other results.",
        "Higher values can be linked to liver or bile-duct conditions, bone growth or bone conditions.",
        {"iu/l": 1},
    ),
    "bilirubin": _t(
        "Total bilirubin", "Liver", "mg/dL", {"general": (0.1, 1.2)},
        ["total bilirubin", "bilirubin total", "serum bilirubin", "bilirubin"],
        "a yellow substance made when old red cells are broken down; the liver clears it",
        "Low values are not a concern.",
        "Higher values can cause yellowing of the skin or eyes and can be linked to liver, bile-duct, or red-cell conditions.",
        {"umol/l": 0.0585},
    ),
    "bilirubin_direct": _t(
        "Direct bilirubin", "Liver", "mg/dL", {"general": (0.0, 0.3)},
        ["direct bilirubin", "conjugated bilirubin", "bilirubin direct"],
        "the part of bilirubin that the liver has already processed",
        "Low values are not a concern.",
        "Higher values can be linked to liver or bile-duct conditions.",
        {"umol/l": 0.0585},
    ),
    # ---------------- Electrolytes & minerals ----------------
    "sodium": _t(
        "Sodium", "Electrolytes", "mmol/L", {"general": (135, 145)},
        ["serum sodium", "sodium"],
        "a mineral that helps control body water and nerve and muscle function",
        "Low sodium can be linked to excess fluid, some medicines, or illness; severe cases need prompt care.",
        "High sodium is often linked to not drinking enough fluid.",
        {"meq/l": 1},
    ),
    "potassium": _t(
        "Potassium", "Electrolytes", "mmol/L", {"general": (3.5, 5.1)},
        ["serum potassium", "potassium"],
        "a mineral that is important for heart rhythm and muscle function",
        "Low potassium can be linked to vomiting, diarrhoea, or some water tablets.",
        "High potassium can be linked to kidney problems or some medicines, and can affect heart rhythm, so a doctor usually reviews it promptly.",
        {"meq/l": 1},
    ),
    "calcium": _t(
        "Calcium", "Electrolytes", "mg/dL", {"general": (8.5, 10.5)},
        ["serum calcium", "total calcium", "calcium"],
        "a mineral needed for bones, nerves and muscles",
        "Low calcium can be linked to low vitamin D or parathyroid problems.",
        "High calcium can be linked to overactive parathyroid glands, some medicines, or dehydration.",
        {"mmol/l": 4.008},
    ),
    # ---------------- Thyroid ----------------
    "tsh": _t(
        "TSH (thyroid stimulating hormone)", "Thyroid", "uIU/mL", {"general": (0.4, 4.0)},
        ["thyroid stimulating hormone", "thyrotropin", "tsh"],
        "a hormone from the brain that tells the thyroid gland how much hormone to make",
        "A low TSH can be linked to an overactive thyroid or some medicines.",
        "A high TSH can be linked to an underactive thyroid. Doctors usually look at it together with T3 and T4.",
        {"miu/l": 1},
    ),
    # ---------------- Vitamins & iron ----------------
    "vitamin_d": _t(
        "Vitamin D (25-OH)", "Vitamins & iron", "ng/mL", {"general": (30, 100)},
        ["25-hydroxy vitamin d", "25 hydroxy vitamin d", "25-oh vitamin d", "25(oh) vitamin d",
         "vitamin d total", "vitamin d3", "vitamin d"],
        "a vitamin that helps your body absorb calcium for strong bones; much of it is made by skin in sunlight",
        "Low levels are common and can be linked to little sun exposure or diet; they can affect bone health.",
        "Very high levels are uncommon and usually come from taking too many supplements.",
        {"nmol/l": 0.4},
        note="Some labs consider 20 ng/mL or above sufficient.",
    ),
    "vitamin_b12": _t(
        "Vitamin B12", "Vitamins & iron", "pg/mL", {"general": (200, 900)},
        ["vitamin b12", "cyanocobalamin", "b12"],
        "a vitamin needed for healthy nerves and red blood cells",
        "Low levels can be linked to diet (especially vegetarian or vegan diets), absorption problems, or some medicines, and can cause tiredness or tingling.",
        "High levels are often from supplements, but can sometimes relate to liver conditions.",
        {"pmol/l": 1.355},
    ),
    "iron": _t(
        "Serum iron", "Vitamins & iron", "ug/dL", {"general": (60, 170)},
        ["serum iron", "iron"],
        "the amount of iron circulating in your blood",
        "Low iron can be linked to diet, blood loss or poor absorption and can lead to anaemia.",
        "High iron can come from supplements or some inherited conditions.",
        {"mcg/dl": 1, "umol/l": 5.585},
    ),
    "tibc": _t(
        "Total iron binding capacity (TIBC)", "Vitamins & iron", "ug/dL", {"general": (250, 450)},
        ["total iron binding capacity", "iron binding capacity", "tibc"],
        "how much iron your blood could carry",
        "Low values can be seen with inflammation or low protein levels.",
        "High values are often seen with iron deficiency.",
        {"mcg/dl": 1},
    ),
    "ferritin": _t(
        "Ferritin", "Vitamins & iron", "ng/mL",
        {"general": (12, 300), "male": (24, 336), "female": (11, 307)},
        ["serum ferritin", "ferritin"],
        "a protein that stores iron; it reflects your iron reserves",
        "Low ferritin usually means low iron stores.",
        "High ferritin can be linked to inflammation, liver conditions, or iron overload.",
        {"ug/l": 1},
    ),
}

# Lines containing these words are never treated as test results.
IGNORED_WORDS = ("ratio", "vldl", "non-hdl", "non hdl", "index")

DISCLAIMER = (
    "HealthDecode gives general educational information to help you understand a laboratory report. "
    "It is NOT a medical diagnosis and does not replace advice from a qualified healthcare professional. "
    "Reference ranges differ between laboratories, so always discuss your results with your doctor."
)
