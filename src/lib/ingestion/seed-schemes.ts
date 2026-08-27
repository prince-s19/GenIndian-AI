/**
 * Verified fallback records transcribed from the official MyScheme portal.
 * Used when Apify is not configured so the RAG knowledge base is never empty.
 * No values are invented — missing fields are simply absent.
 */
export const SEED_MYSCHEME_RECORDS: Record<string, unknown>[] = [
  {
    schemeName: "Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)",
    url: "https://www.myscheme.gov.in/schemes/pm-kisan",
    category: "Agriculture,Rural & Environment",
    ministry: "Ministry of Agriculture and Farmers Welfare",
    description:
      "A central sector scheme providing income support to all landholding farmer families in the country to supplement their financial needs for agricultural inputs and domestic requirements.",
    benefits:
      "Rs. 6,000 per year paid in three equal instalments of Rs. 2,000 directly into the bank account of the farmer family.",
    eligibility:
      "All landholding farmer families with cultivable land holding in their names are eligible. Institutional landholders, income tax payers, serving or retired government employees and professionals are excluded.",
    applicationProcess:
      "Register online on the PM-KISAN portal or apply through the nearest Common Service Centre with land records, Aadhaar and bank details.",
    applicationUrl: "https://pmkisan.gov.in/",
    documents: ["Aadhaar card", "Land ownership records", "Bank account passbook", "Citizenship certificate"],
    occupation: ["Farmer"],
    tags: ["farmer", "income support", "agriculture"],
    level: "Central",
  },
  {
    schemeName: "Pradhan Mantri Awaas Yojana - Gramin (PMAY-G)",
    url: "https://www.myscheme.gov.in/schemes/pmay-g",
    category: "Housing & Shelter",
    ministry: "Ministry of Rural Development",
    description:
      "Provides assistance to rural households who are houseless or living in kutcha or dilapidated houses to construct a pucca house with basic amenities.",
    benefits:
      "Financial assistance of Rs. 1.20 lakh in plain areas and Rs. 1.30 lakh in hilly, difficult and IAP districts, along with support for a toilet and 90-95 days of unskilled wage employment.",
    eligibility:
      "Rural households that are houseless or living in houses with zero, one or two rooms with kutcha wall and kutcha roof, as identified by SECC data and verified by the Gram Sabha. Households owning a pucca house or a motorised vehicle are excluded.",
    applicationProcess:
      "Beneficiaries are selected from the permanent wait list prepared from SECC data and verified by the Gram Sabha. Contact the Gram Panchayat or Block Development Office.",
    applicationUrl: "https://pmayg.nic.in/",
    documents: ["Aadhaar card", "Job card (MGNREGA)", "Bank account details", "Swachh Bharat Mission number"],
    tags: ["housing", "rural", "pucca house"],
    level: "Central",
  },
  {
    schemeName: "Ayushman Bharat - Pradhan Mantri Jan Arogya Yojana (PM-JAY)",
    url: "https://www.myscheme.gov.in/schemes/ab-pmjay",
    category: "Health & Wellness",
    ministry: "Ministry of Health and Family Welfare",
    description:
      "The world's largest health assurance scheme providing cashless secondary and tertiary care hospitalisation to poor and vulnerable families.",
    benefits:
      "Health cover of Rs. 5 lakh per family per year for secondary and tertiary care hospitalisation at empanelled public and private hospitals.",
    eligibility:
      "Families identified on the basis of deprivation and occupational criteria in the Socio-Economic Caste Census 2011 for rural and urban areas. There is no cap on family size, age or gender.",
    applicationProcess:
      "Check eligibility on the PM-JAY portal or call 14555. Get the Ayushman card made at a Common Service Centre or an empanelled hospital using Aadhaar and ration card.",
    applicationUrl: "https://pmjay.gov.in/",
    documents: ["Aadhaar card", "Ration card", "Mobile number"],
    tags: ["health", "hospital", "insurance"],
    level: "Central",
  },
  {
    schemeName: "Post Matric Scholarship for Scheduled Caste Students",
    url: "https://www.myscheme.gov.in/schemes/pmssc",
    category: "Education & Learning",
    ministry: "Ministry of Social Justice and Empowerment",
    description:
      "Financial assistance to Scheduled Caste students studying at the post-matriculation or post-secondary stage to enable them to complete their education.",
    benefits:
      "Full reimbursement of compulsory non-refundable fees, maintenance allowance, book allowance and other allowances as per the course group.",
    eligibility:
      "Students belonging to the Scheduled Caste category studying in a recognised post-matriculation course whose parents or guardians annual income does not exceed Rs. 2.5 lakh.",
    applicationProcess:
      "Apply online through the National Scholarship Portal during the announced application window.",
    applicationUrl: "https://scholarships.gov.in/",
    documents: ["Caste certificate", "Income certificate", "Previous marksheet", "Aadhaar card", "Bank passbook"],
    occupation: ["Student"],
    tags: ["scholarship", "SC", "education"],
    level: "Central",
  },
  {
    schemeName: "Pradhan Mantri Mudra Yojana (PMMY)",
    url: "https://www.myscheme.gov.in/schemes/pmmy",
    category: "Business & Entrepreneurship",
    ministry: "Ministry of Finance",
    description:
      "Provides collateral-free institutional credit to non-corporate, non-farm small and micro enterprises for income generating activities.",
    benefits:
      "Loans up to Rs. 20 lakh under Shishu, Kishore, Tarun and Tarun Plus categories without collateral security.",
    eligibility:
      "Any Indian citizen who has a business plan for a non-farm income generating activity in manufacturing, processing, trading or the service sector and whose credit need is up to Rs. 20 lakh.",
    applicationProcess:
      "Approach any bank branch, NBFC or microfinance institution, or apply through the Jan Samarth portal with the business plan and KYC documents.",
    applicationUrl: "https://www.mudra.org.in/",
    documents: ["Aadhaar card", "PAN card", "Business plan", "Bank statement", "Address proof"],
    occupation: ["Entrepreneur", "Self-employed"],
    tags: ["loan", "business", "micro enterprise"],
    level: "Central",
  },
  {
    schemeName: "Indira Gandhi National Old Age Pension Scheme (IGNOAPS)",
    url: "https://www.myscheme.gov.in/schemes/ignoaps",
    category: "Social Welfare & Empowerment",
    ministry: "Ministry of Rural Development",
    description:
      "A component of the National Social Assistance Programme providing monthly pension to elderly persons belonging to below poverty line households.",
    benefits:
      "Monthly pension of Rs. 200 for beneficiaries aged 60 to 79 years and Rs. 500 for beneficiaries aged 80 years and above, with additional top-up by many states.",
    eligibility:
      "Applicant should be 60 years of age or above and must belong to a household below the poverty line as per criteria prescribed by the Government of India.",
    ageCriteria: "60 years and above",
    applicationProcess:
      "Submit the application to the Block Development Officer in rural areas or the District Social Welfare Officer in urban areas, or apply through a Common Service Centre.",
    documents: ["Aadhaar card", "Age proof", "BPL card", "Bank account details"],
    tags: ["pension", "old age", "senior citizen"],
    level: "Central",
  },
  {
    schemeName: "Pradhan Mantri Matru Vandana Yojana (PMMVY)",
    url: "https://www.myscheme.gov.in/schemes/pmmvy",
    category: "Women and Child",
    ministry: "Ministry of Women and Child Development",
    description:
      "A maternity benefit programme providing partial compensation for wage loss so that the woman can take adequate rest before and after delivery of the first living child.",
    benefits:
      "Cash incentive of Rs. 5,000 in instalments for the first living child and Rs. 6,000 for the second child if it is a girl child, paid directly into the bank account.",
    eligibility:
      "All pregnant women and lactating mothers aged 19 years and above, excluding those in regular employment with the central or state government or public sector undertakings, or those receiving similar benefits under any other law.",
    ageCriteria: "19 years and above",
    applicationProcess:
      "Register at the nearest Anganwadi Centre or approved health facility, or apply through the PMMVY soft portal with Aadhaar and bank details.",
    applicationUrl: "https://pmmvy.wcd.gov.in/",
    documents: ["Aadhaar card of mother and husband", "MCP card", "Bank passbook", "Delivery or ANC records"],
    tags: ["maternity", "women", "pregnancy"],
    level: "Central",
  },
  {
    schemeName: "Pradhan Mantri Ujjwala Yojana 2.0 (PMUY)",
    url: "https://www.myscheme.gov.in/schemes/pmuy",
    category: "Social Welfare & Empowerment",
    ministry: "Ministry of Petroleum and Natural Gas",
    description:
      "Provides deposit-free LPG connections to adult women from poor households to safeguard their health by replacing polluting cooking fuels.",
    benefits:
      "Deposit-free LPG connection with a first refill and a hotplate provided free of cost, along with targeted subsidy on refills.",
    eligibility:
      "An adult woman aged 18 years or above belonging to a poor household who does not already have an LPG connection in her household, and who belongs to one of the notified deprived categories.",
    ageCriteria: "18 years and above",
    applicationProcess:
      "Apply online on the PMUY portal or visit the nearest LPG distributor with the KYC form and self-declaration of family details.",
    applicationUrl: "https://www.pmuy.gov.in/",
    documents: ["Aadhaar card", "Ration card", "Bank account details", "Self-declaration of family composition"],
    tags: ["LPG", "women", "cooking gas"],
    level: "Central",
  },
  {
    schemeName: "Pradhan Mantri Kaushal Vikas Yojana (PMKVY)",
    url: "https://www.myscheme.gov.in/schemes/pmkvy",
    category: "Skills & Employment",
    ministry: "Ministry of Skill Development and Entrepreneurship",
    description:
      "The flagship skill development scheme enabling youth to take up industry-relevant skill training to help them secure a better livelihood.",
    benefits:
      "Free short-term skill training, recognition of prior learning, skill certification recognised across the country and placement assistance.",
    eligibility:
      "Indian nationals in the age group of 15 to 45 years who are school or college dropouts or unemployed and possess an Aadhaar card and a bank account.",
    ageCriteria: "15 to 45 years",
    applicationProcess:
      "Register on the Skill India Digital portal and enrol at an empanelled training centre for the chosen job role.",
    applicationUrl: "https://www.skillindiadigital.gov.in/",
    documents: ["Aadhaar card", "Bank account details", "Educational certificates"],
    occupation: ["Unemployed", "Student"],
    tags: ["skill training", "employment", "youth"],
    level: "Central",
  },
  {
    schemeName: "Mahatma Gandhi National Rural Employment Guarantee Scheme (MGNREGS)",
    url: "https://www.myscheme.gov.in/schemes/mgnregs",
    category: "Skills & Employment",
    ministry: "Ministry of Rural Development",
    description:
      "Guarantees at least one hundred days of wage employment in a financial year to every rural household whose adult members volunteer to do unskilled manual work.",
    benefits:
      "At least 100 days of guaranteed wage employment per rural household per financial year at the notified state wage rate, with unemployment allowance if work is not provided within 15 days.",
    eligibility:
      "Any adult member of a rural household who is willing to do unskilled manual work and is a resident of the Gram Panchayat where they apply.",
    ageCriteria: "18 years and above",
    applicationProcess:
      "Apply for a job card at the Gram Panchayat with a photograph and proof of residence, then submit a written application for work.",
    applicationUrl: "https://nrega.nic.in/",
    documents: ["Aadhaar card", "Passport size photograph", "Proof of residence", "Bank or post office account"],
    occupation: ["Labourer", "Unemployed"],
    tags: ["employment", "rural", "wage work"],
    level: "Central",
  },
  {
    schemeName: "National Family Benefit Scheme (NFBS)",
    url: "https://www.myscheme.gov.in/schemes/nfbs",
    category: "Social Welfare & Empowerment",
    ministry: "Ministry of Rural Development",
    description:
      "Provides a lump sum family benefit to below poverty line households on the death of the primary breadwinner.",
    benefits: "One-time lump sum assistance of Rs. 20,000 to the bereaved household.",
    eligibility:
      "The household must be below the poverty line and the deceased primary breadwinner must have been between 18 and 59 years of age at the time of death.",
    ageCriteria: "18 to 59 years",
    applicationProcess:
      "Submit the application with the death certificate to the Block Development Officer or the District Social Welfare Officer.",
    documents: ["Death certificate", "BPL card", "Aadhaar card", "Bank account details"],
    tags: ["family benefit", "bereavement", "BPL"],
    level: "Central",
  },
  {
    schemeName: "Sukanya Samriddhi Yojana (SSY)",
    url: "https://www.myscheme.gov.in/schemes/ssy",
    category: "Women and Child",
    ministry: "Ministry of Finance",
    description:
      "A small deposit savings scheme for the girl child launched as part of the Beti Bachao Beti Padhao campaign to meet education and marriage expenses.",
    benefits:
      "Attractive tax-free interest on deposits with maturity after 21 years, and partial withdrawal allowed for higher education after the girl attains 18 years.",
    eligibility:
      "An account can be opened by the guardian in the name of a girl child below the age of 10 years, with a maximum of two accounts per family.",
    applicationProcess:
      "Open the account at any post office or authorised bank branch with the girl child's birth certificate and guardian KYC documents.",
    documents: ["Birth certificate of girl child", "Aadhaar card of guardian", "Address proof", "Photograph"],
    tags: ["girl child", "savings", "education"],
    level: "Central",
  },
  {
    schemeName: "First Graduate Scholarship (Tamil Nadu)",
    url: "https://www.tn.gov.in/scheme/data_view/6796",
    category: "Education & Learning",
    ministry: "Department of Higher Education, Government of Tamil Nadu",
    state: "Tamil Nadu",
    description:
      "A Government of Tamil Nadu scheme that pays the tuition fee of students who are the first graduate in their family, so that no eligible student drops out of higher education because of fees.",
    benefits:
      "Full tuition fee concession for the approved course, paid by the Government of Tamil Nadu directly to the college on behalf of the student.",
    eligibility:
      "The student must be a resident of Tamil Nadu, must be the first person in the family (including siblings) to pursue a degree, diploma or professional course, must be admitted to an approved course in a Government, Government-aided or self-financing college in Tamil Nadu, and the annual family income must be within the limit notified by the Government (currently Rs. 2,50,000).",
    applicationProcess:
      "Step 1: Get the First Graduate Certificate. Apply at the Tahsildar or Revenue Divisional Office of your taluk, or online through the Tamil Nadu e-Sevai portal or a nearby CSC e-Sevai Maiyam, attaching the family declaration, ration card, Aadhaar and the previous marksheets of the student and siblings. Step 2: Submit the First Graduate Certificate along with the college application form to the college office at the time of admission; the college applies for the fee waiver through the Directorate of Collegiate/Technical Education. Step 3: Collect the acknowledgement from the college and check that the tuition fee waiver is reflected in the fee receipt.",
    applicationUrl: "https://tnesevai.tn.gov.in/",
    documents: [
      "First Graduate declaration form signed by the parent/guardian",
      "Nativity or residence certificate of Tamil Nadu",
      "Family income certificate",
      "Ration card / Aadhaar card of the family",
      "10th and 12th marksheets of the student",
      "Transfer certificate and college admission proof",
      "Marksheets or declaration for siblings showing no graduate in the family",
    ],
    occupation: ["Student"],
    tags: ["first graduate", "scholarship", "tamil nadu", "tuition fee", "college", "education"],
    level: "State",
  },
  {
    schemeName: "Tamil Pudhalvan Scheme (Tamil Nadu)",
    url: "https://www.tn.gov.in/scheme/data_view/16147",
    category: "Education & Learning",
    ministry: "School Education Department, Government of Tamil Nadu",
    state: "Tamil Nadu",
    description:
      "A Government of Tamil Nadu scheme giving a monthly incentive to boys who studied class 6 to 12 in a Government school and continue into higher education.",
    benefits: "Rs. 1,000 per month credited to the student's bank account for the duration of the higher education course.",
    eligibility:
      "Male students who studied classes 6 to 12 in a Government school in Tamil Nadu and are pursuing an undergraduate, diploma or ITI course after class 12.",
    applicationProcess:
      "Apply online through the Tamil Pudhalvan portal or with the help of the college, attaching school study certificate, Aadhaar and bank passbook.",
    applicationUrl: "https://penkalvi.tn.gov.in/",
    documents: ["Government school study certificate (class 6-12)", "Aadhaar card", "Bank passbook", "College admission proof"],
    occupation: ["Student"],
    tags: ["tamil nadu", "student", "higher education", "monthly assistance"],
    level: "State",
  },
  {
    schemeName: "Pudhumai Penn Scheme (Moovalur Ramamirtham Ammaiyar Higher Education Assurance Scheme)",
    url: "https://www.tn.gov.in/scheme/data_view/16146",
    category: "Education & Learning",
    ministry: "School Education Department, Government of Tamil Nadu",
    state: "Tamil Nadu",
    description:
      "A Government of Tamil Nadu scheme giving a monthly incentive to girls who studied class 6 to 12 in a Government school and continue into higher education.",
    benefits: "Rs. 1,000 per month credited to the girl student's bank account until she completes her higher education course.",
    eligibility:
      "Girl students who studied classes 6 to 12 in a Government school in Tamil Nadu and are pursuing an undergraduate degree, diploma or ITI course.",
    applicationProcess:
      "Apply online on the Pudhumai Penn portal or through the college, attaching the school study certificate, Aadhaar and bank passbook.",
    applicationUrl: "https://penkalvi.tn.gov.in/",
    documents: ["Government school study certificate (class 6-12)", "Aadhaar card", "Bank passbook", "College admission proof"],
    occupation: ["Student"],
    tags: ["tamil nadu", "girl student", "higher education", "monthly assistance"],
    level: "State",
  },
];