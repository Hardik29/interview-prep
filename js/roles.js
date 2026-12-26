'use strict';

/* ============================================================
   Role families: skills with subskills, interview rounds and the rubric
   an answer is judged on. These are starting templates. With an API key,
   Sarvam 105B tailors them to the title, company and job description.
   ============================================================ */
const Roles = (() => {
  /* Round kinds: what each one asks for, and the question type it produces. */
  const KINDS = {
    screening: { type: 'hr', label: 'Recruiter screen', rule: 'motivation, background, fit, notice period and career goals' },
    technical: { type: 'technical', label: 'Technical', rule: 'role skills and technical decisions; no "tell me about yourself" and no HR questions' },
    assessment: { type: 'technical', label: 'Assessment', rule: 'a small task the candidate can solve in writing: give the inputs and ask for the working, not only the answer' },
    design: { type: 'design', label: 'Design', rule: 'an open design problem with constraints; check scope, trade-offs and failure handling' },
    case: { type: 'case', label: 'Case study', rule: 'a short business case with a few numbers; check structure, maths, insight and recommendation' },
    scenario: { type: 'scenario', label: 'Scenario', rule: 'a realistic situation from this job; ask what the candidate would do and why' },
    portfolio: { type: 'portfolio', label: 'Work review', rule: 'past work from the resume: decisions, constraints, impact and what they would change' },
    behavioural: { type: 'behavioural', label: 'Behavioural', rule: 'a real past example (STAR story)' },
    managerial: { type: 'managerial', label: 'Hiring manager', rule: 'ownership, prioritisation, conflict, working style and expectations for the first months' },
  };

  const B = ['behavioural', 'Behavioural', 'Past examples of ownership, conflict and learning'];
  const M = ['managerial', 'Hiring manager', 'Priorities, working style and fit with the team'];
  const S = ['screening', 'Recruiter screen', 'Background, motivation and logistics'];

  const FAMILIES = [
    { id: 'cybersecurity', name: 'Cybersecurity', match: /cyber|security (analyst|engineer|architect|consultant|operations)|information security|infosec|\bsoc\b|penetration|ethical hack/i,
      persona: 'a security lead who asks how you would notice it, contain it and prove it',
      skills: { 'Threats and vulnerabilities': ['Common attacks', 'Risk rating'], 'Monitoring and detection': ['Logs', 'False alarms'], 'Incident response': ['Containment', 'Evidence', 'Reporting'], 'Network and cloud security': ['Segmentation', 'Hardening'], 'Identity and access': ['Least privilege', 'Authentication'], 'Governance and compliance': ['Policies', 'Audits'], 'Communicating risk': ['Explaining to non-experts'] },
      rounds: [S, ['technical', 'Security fundamentals', 'Attacks, defences and access control'], ['scenario', 'Incident scenario', 'Detect, contain and report an incident'], ['design', 'Secure design', 'Protect a system under constraints'], B, M],
      rubric: ['Technical accuracy', 'Risk judgement', 'Method', 'Communication'] },
    { id: 'software', name: 'Software Engineering', match: /software|developer|sde\b|swe\b|full.?stack|front.?end|back.?end|programmer|mobile engineer|android|ios\b/i,
      persona: 'a senior engineer who cares about correctness, complexity and trade-offs',
      skills: { 'Data structures and algorithms': ['Complexity analysis', 'Choosing a structure', 'Edge cases'], 'System design': ['Scaling', 'Data modelling', 'Failure handling'], 'Coding quality': ['Readability', 'Refactoring'], 'Testing and debugging': ['Test design', 'Root cause analysis'], 'APIs and databases': ['Schema design', 'Indexing', 'API contracts'], 'Delivery and operations': ['CI/CD', 'Monitoring'], 'Technical communication': ['Explaining trade-offs'] },
      rounds: [S, ['assessment', 'Online assessment', 'Data structures, algorithms and complexity'], ['technical', 'Coding interview', 'Problem solving, testing and edge cases'], ['design', 'System design', 'Scale, data model and trade-offs'], B, M],
      rubric: ['Correctness', 'Problem solving', 'Trade-offs', 'Communication'] },
    { id: 'data-engineering', name: 'Data Engineering', match: /data engineer|etl|analytics engineer|big data|data platform|data warehouse|databricks|spark/i,
      persona: 'a data platform lead who cares about reliability, cost and data quality',
      skills: { 'SQL': ['Window functions', 'Query tuning', 'Joins'], 'Data modelling': ['Star schema', 'Slowly changing dimensions'], 'Pipelines and orchestration': ['Idempotency', 'Backfills', 'Scheduling'], 'Distributed processing': ['Partitioning', 'Data skew', 'Shuffles'], 'Streaming': ['Watermarks', 'Exactly-once'], 'Data quality': ['Validation', 'Lineage'], 'Cloud and cost': ['Storage formats', 'Cost control'], 'Python': ['Testing', 'Packaging'] },
      rounds: [S, ['assessment', 'SQL assessment', 'Joins, window functions and query tuning'], ['technical', 'Pipelines and Spark', 'Orchestration, partitioning and failures'], ['design', 'Data system design', 'End-to-end pipeline and warehouse design'], B, M],
      rubric: ['Technical accuracy', 'Reliability thinking', 'Trade-offs', 'Communication'] },
    { id: 'ai-ml', name: 'AI and Machine Learning', match: /machine learning|\bml\b|\bai\b|data scien|deep learning|nlp|computer vision|genai|llm/i,
      persona: 'an applied scientist who asks how you know that the model works',
      skills: { 'Machine learning fundamentals': ['Bias and variance', 'Regularisation', 'Loss functions'], 'Statistics and experiments': ['Hypothesis tests', 'A/B tests'], 'Model evaluation': ['Metric choice', 'Leakage', 'Offline vs online'], 'Feature engineering and data': ['Missing data', 'Imbalance'], 'Deep learning and LLMs': ['Transformers', 'Fine-tuning', 'Retrieval'], 'ML system design': ['Serving', 'Monitoring drift'], 'Python and coding': ['Vectorisation'], 'Business framing': ['Problem definition'] },
      rounds: [S, ['technical', 'ML fundamentals', 'Models, metrics and statistics'], ['assessment', 'Coding and data', 'Python, SQL and data handling'], ['design', 'ML system design', 'From problem framing to monitoring'], ['portfolio', 'Project deep dive', 'A model you shipped and its impact'], B],
      rubric: ['Technical depth', 'Evaluation rigour', 'Practicality', 'Communication'] },
    { id: 'product', name: 'Product Management', match: /product (manager|owner|lead)|\bapm\b|\bpm\b|head of product/i,
      persona: 'a product leader who pushes for the user problem before the feature',
      skills: { 'Product sense': ['User segments', 'Problem framing', 'Prioritising solutions'], 'Analytical thinking': ['Success metrics', 'Diagnosing a metric drop'], 'Execution': ['Scope', 'Trade-offs', 'Launch'], 'Strategy': ['Market', 'Competition', 'Moat'], 'Leadership and influence': ['Conflict', 'Alignment'], 'Technical fluency': ['Working with engineers'], 'User research': ['Interviews', 'Evidence'] },
      rounds: [S, ['case', 'Product sense', 'Design or improve a product for a user group'], ['case', 'Analytical thinking', 'Goals, metrics and diagnosis'], ['scenario', 'Execution', 'Trade-offs, launch and stakeholder conflict'], ['behavioural', 'Leadership', 'Influence, conflict and ownership'], M],
      rubric: ['User focus', 'Structure', 'Prioritisation', 'Communication'] },
    { id: 'business-analysis', name: 'Business Analysis', match: /business analyst|data analyst|bi analyst|systems analyst|reporting analyst|power bi|analytics/i,
      persona: 'an analytics manager who wants a clear answer and the evidence for it',
      skills: { 'Requirements gathering': ['Stakeholder interviews', 'User stories'], 'SQL and data': ['Aggregation', 'Joins', 'Data checks'], 'Process analysis': ['Process maps', 'Root cause'], 'Dashboards and storytelling': ['Choosing metrics', 'Clear charts'], 'Statistics': ['Sampling', 'Interpreting tests'], 'Problem solving': ['Structuring', 'Estimation'], 'Stakeholder management': ['Pushback', 'Alignment'] },
      rounds: [S, ['assessment', 'Data assessment', 'SQL, spreadsheets and interpretation'], ['case', 'Business case', 'Structure a problem and recommend'], ['scenario', 'Stakeholder scenario', 'Unclear or conflicting requirements'], B, M],
      rubric: ['Structure', 'Analytical accuracy', 'Business insight', 'Communication'] },
    { id: 'consulting', name: 'Consulting', match: /consult|strategy associate|advisory|engagement manager/i,
      persona: 'a consulting manager who interrupts to test your structure',
      skills: { 'Case structuring': ['Issue trees', 'Hypotheses'], 'Quantitative reasoning': ['Market sizing', 'Break-even'], 'Business judgement': ['Profitability', 'Growth'], 'Synthesis': ['Answer first', 'Recommendation'], 'Client communication': ['Difficult clients'], 'Leadership examples': ['Impact', 'Teamwork'] },
      rounds: [S, ['case', 'Case interview 1', 'Profitability or market entry'], ['case', 'Case interview 2', 'Market sizing and recommendation'], ['behavioural', 'Personal experience', 'Two long stories on impact and leadership'], ['managerial', 'Partner interview', 'Judgement, presence and motivation']],
      rubric: ['Structure', 'Quantitative accuracy', 'Insight', 'Synthesis'] },
    { id: 'finance', name: 'Finance', match: /financ|account|audit|banking|treasury|equity|investment|risk analyst|\bfp&?a\b|chartered/i,
      persona: 'a finance lead who checks every number and assumption',
      skills: { 'Accounting': ['Three statements', 'Accruals', 'Working capital'], 'Financial modelling': ['Drivers', 'Scenarios'], 'Valuation': ['DCF', 'Multiples'], 'Analysis and reporting': ['Variance analysis', 'Budgeting'], 'Risk and controls': ['Internal controls', 'Compliance'], 'Commercial awareness': ['Rates', 'Sector view'], 'Attention to detail': ['Reconciliation'] },
      rounds: [S, ['technical', 'Finance technical', 'Accounting, valuation and statements'], ['assessment', 'Modelling task', 'Forecast, variance and assumptions'], ['case', 'Investment or business case', 'Recommend with numbers'], B, M],
      rubric: ['Accuracy', 'Reasoning', 'Commercial judgement', 'Communication'] },
    { id: 'marketing', name: 'Marketing', match: /market|brand|seo\b|content (strateg|lead|manager|writer)|growth|social media|copywriter/i,
      persona: 'a marketing head who asks what moved and how you know',
      skills: { 'Customer insight': ['Segmentation', 'Positioning'], 'Campaign planning': ['Channels', 'Budget'], 'Performance analytics': ['CAC and LTV', 'Attribution'], 'Content and creative': ['Briefs', 'Messaging'], 'Growth experiments': ['Hypotheses', 'Test design'], 'Brand': ['Consistency', 'Trust'], 'Stakeholder management': ['Sales alignment'] },
      rounds: [S, ['portfolio', 'Campaign review', 'Campaigns you ran and their results'], ['case', 'Marketing case', 'Plan a launch with a budget'], ['technical', 'Analytics and channels', 'Metrics, attribution and tests'], B, M],
      rubric: ['Customer insight', 'Strategy', 'Measurement', 'Communication'] },
    { id: 'sales', name: 'Sales', match: /sales|account executive|business development|\bbdr\b|\bsdr\b|account manager|inside sales/i,
      persona: 'a sales director who plays a sceptical buyer',
      skills: { 'Discovery': ['Open questions', 'Finding pain'], 'Objection handling': ['Price', 'Timing', 'Competitor'], 'Pipeline management': ['Forecasting', 'Qualification'], 'Negotiation and closing': ['Concessions', 'Next steps'], 'Product and market knowledge': ['Value pitch'], 'Resilience': ['Missed targets'], 'Account growth': ['Upsell', 'Renewal'] },
      rounds: [S, ['scenario', 'Role play', 'Discovery call and objections'], ['case', 'Territory plan', 'How you would hit the number'], ['behavioural', 'Track record', 'Deals won and lost'], M],
      rubric: ['Discovery', 'Persuasion', 'Results evidence', 'Communication'] },
    { id: 'design', name: 'UX/UI Design', match: /ux|ui\b|user experience|product design|interaction design|graphic design|visual design|designer/i,
      persona: 'a design lead who asks why at every decision',
      skills: { 'User research': ['Interviews', 'Usability tests'], 'Interaction design': ['Flows', 'States and errors'], 'Visual design': ['Hierarchy', 'Typography'], 'Prototyping': ['Fidelity choice'], 'Accessibility': ['Contrast', 'Keyboard and screen readers'], 'Design systems': ['Components', 'Governance'], 'Design rationale': ['Trade-offs', 'Handling critique'], 'Measuring impact': ['Success metrics'] },
      rounds: [S, ['portfolio', 'Portfolio review', 'Two projects: problem, process and impact'], ['design', 'Design exercise', 'Design a flow under constraints'], ['scenario', 'App critique', 'Critique a product and improve it'], ['behavioural', 'Collaboration', 'Working with product and engineering'], M],
      rubric: ['User focus', 'Design process', 'Craft', 'Communication'] },
    { id: 'hr', name: 'Human Resources', match: /human resource|\bhr\b|recruit|talent|people (ops|partner|operations)|learning and development|compensation/i,
      persona: 'an HR head who tests judgement and confidentiality',
      skills: { 'Talent acquisition': ['Sourcing', 'Structured interviews'], 'Employee relations': ['Grievances', 'Investigations'], 'Labour law and policy': ['Compliance', 'Policy design'], 'Performance management': ['Feedback', 'Improvement plans'], 'Compensation and benefits': ['Benchmarks'], 'People analytics': ['Attrition', 'Engagement'], 'Business partnering': ['Advising managers'] },
      rounds: [S, ['scenario', 'Employee relations', 'Sensitive situations and policy'], ['technical', 'HR knowledge', 'Hiring, law, pay and performance'], ['case', 'People case', 'Reduce attrition or scale hiring'], B, M],
      rubric: ['Judgement', 'Policy knowledge', 'Empathy', 'Communication'] },
    { id: 'project', name: 'Project Management', match: /project manager|program manager|programme|scrum|delivery manager|\bpmo\b|project coordinator/i,
      persona: 'a programme director who asks what you did when it went wrong',
      skills: { 'Planning and scheduling': ['Critical path', 'Estimates'], 'Risk management': ['Risk log', 'Mitigation'], 'Stakeholder management': ['Escalation', 'Reporting'], 'Agile delivery': ['Sprints', 'Backlog'], 'Budget and scope': ['Change control'], 'Team leadership': ['Motivation', 'Conflict'], 'Recovery': ['Late projects'] },
      rounds: [S, ['scenario', 'Delivery scenario', 'A late project with fixed scope'], ['technical', 'Methods and tools', 'Planning, risk and agile practice'], ['portfolio', 'Project deep dive', 'A complex project you ran'], B, M],
      rubric: ['Planning', 'Risk judgement', 'Leadership', 'Communication'] },
    { id: 'customer-success', name: 'Customer Success', match: /customer (success|support|experience|service)|client success|support (engineer|specialist)|implementation (manager|specialist)/i,
      persona: 'a customer success lead who plays an unhappy customer',
      skills: { 'Onboarding': ['Time to value', 'Success plans'], 'Relationship management': ['Business reviews', 'Champions'], 'Retention and renewal': ['Health scores', 'Churn risk'], 'Problem solving': ['Triage', 'Escalation'], 'Product knowledge': ['Explaining simply'], 'Difficult conversations': ['Angry customers', 'Saying no'], 'Expansion': ['Finding needs'] },
      rounds: [S, ['scenario', 'Customer role play', 'An unhappy customer near renewal'], ['case', 'Account plan', 'Prioritise a book of accounts'], ['technical', 'Product and tools', 'Health metrics and troubleshooting'], B, M],
      rubric: ['Empathy', 'Problem solving', 'Commercial awareness', 'Communication'] },
    { id: 'cloud', name: 'Cloud and DevOps', match: /cloud|devops|\bsre\b|site reliability|platform engineer|infrastructure|system administrator|kubernetes/i,
      persona: 'a platform lead who asks what happens when it fails at night',
      skills: { 'Cloud services': ['Compute', 'Storage', 'Networking'], 'Automation': ['Infrastructure as code', 'Scripting'], 'Delivery pipelines': ['Releases', 'Rollback'], 'Containers and orchestration': ['Scheduling', 'Limits'], 'Reliability': ['Monitoring', 'Incident response', 'Service goals'], 'Security': ['Access', 'Secrets'], 'Cost': ['Sizing', 'Waste'] },
      rounds: [S, ['technical', 'Cloud and Linux', 'Networking, compute, storage and access'], ['scenario', 'Outage scenario', 'Find the cause and restore service'], ['design', 'Infrastructure design', 'A reliable platform with a budget'], B, M],
      rubric: ['Technical accuracy', 'Reliability thinking', 'Trade-offs', 'Communication'] },
    { id: 'healthcare', name: 'Healthcare', match: /nurs|hospital|healthcare|health care|clinic|medical|pharma|physio|patient|public health|doctor/i,
      persona: 'a senior clinical or hospital manager who puts patient safety first',
      skills: { 'Patient safety': ['Risk', 'Escalation'], 'Professional knowledge': ['Procedures', 'Standards'], 'Records and compliance': ['Documentation', 'Consent', 'Privacy'], 'Prioritisation': ['Triage', 'Workload'], 'Patient communication': ['Bad news', 'Families'], 'Teamwork and handover': ['Shift handover', 'Disagreement'], 'Service administration': ['Scheduling', 'Billing', 'Quality'] },
      rounds: [S, ['technical', 'Professional knowledge', 'Standards, procedures and documentation'], ['scenario', 'Patient or service scenario', 'Safety and priorities under pressure'], B, M],
      rubric: ['Safety', 'Professional knowledge', 'Empathy', 'Communication'] },
    { id: 'legal', name: 'Legal', match: /legal|lawyer|advocate|attorney|counsel|paralegal|solicitor|company secretary|contracts? (manager|specialist)/i,
      persona: 'a senior lawyer who wants the issue, the rule and the risk in that order',
      skills: { 'Legal research': ['Sources', 'Current law'], 'Issue spotting': ['Facts', 'Risks'], 'Drafting': ['Contracts', 'Clear clauses'], 'Negotiation': ['Positions', 'Fallbacks'], 'Compliance and ethics': ['Conflicts', 'Confidentiality'], 'Client advice': ['Plain language', 'Commercial view'], 'Case or matter management': ['Deadlines', 'Evidence'] },
      rounds: [S, ['technical', 'Legal knowledge', 'The areas of law this job uses'], ['case', 'Problem question', 'Facts, issues, law and advice'], ['assessment', 'Drafting task', 'A clause, note or letter'], B, M],
      rubric: ['Issue spotting', 'Legal reasoning', 'Practical advice', 'Clarity'] },
    { id: 'research', name: 'Research', match: /research|scientist|scholar|laborator|\blab\b|postdoc/i,
      persona: 'a research head who asks how you know',
      skills: { 'Research design': ['Questions', 'Controls'], 'Methods': ['Choice of method', 'Sampling'], 'Data analysis': ['Statistics', 'Uncertainty'], 'Literature review': ['Search', 'Critical reading'], 'Writing and publishing': ['Structure', 'Peer review'], 'Research ethics': ['Consent', 'Integrity'], 'Presenting findings': ['Different audiences'] },
      rounds: [S, ['portfolio', 'Research talk', 'Your question, method, result and limits'], ['technical', 'Methods and analysis', 'Design, statistics and validity'], ['case', 'New study', 'Design a study with limited means'], B, M],
      rubric: ['Rigour', 'Method choice', 'Honesty about limits', 'Communication'] },
    { id: 'operations', name: 'Operations', match: /operations|supply chain|logistics|procurement|warehouse|plant|process (engineer|excellence)|manufacturing|admin/i,
      persona: 'an operations head who looks for the bottleneck',
      skills: { 'Process improvement': ['Lean', 'Bottlenecks'], 'Capacity and planning': ['Forecasting', 'Staffing'], 'Supply chain': ['Inventory', 'Vendors'], 'Metrics and reporting': ['Service levels', 'Root cause'], 'Cost management': ['Unit cost'], 'Quality and safety': ['Audits'], 'Team leadership': ['Shift management', 'Coaching'] },
      rounds: [S, ['case', 'Operations case', 'Find and fix a bottleneck'], ['scenario', 'Operational scenario', 'A disruption with limited resources'], ['technical', 'Planning and metrics', 'Capacity, inventory and service levels'], B, M],
      rubric: ['Process thinking', 'Data use', 'Practicality', 'Communication'] },
    { id: 'custom', name: 'Custom role', match: /$^/,
      persona: 'an experienced hiring manager in this profession',
      skills: { 'Role knowledge': ['Core concepts', 'Tools'], 'Problem solving': ['Structuring', 'Judgement'], 'Planning and execution': ['Priorities', 'Follow-through'], 'Quality and standards': ['Regulations', 'Accuracy'], 'Working with people': ['Stakeholders', 'Conflict'], 'Communication': ['Clarity', 'Listening'] },
      rounds: [S, ['technical', 'Role knowledge', 'Core concepts and daily tools'], ['scenario', 'Job scenario', 'Realistic situations from this job'], ['portfolio', 'Experience deep dive', 'Your most relevant work'], B, M],
      rubric: ['Role knowledge', 'Judgement', 'Evidence', 'Communication'] },
  ];

  const byId = (id) => FAMILIES.find((f) => f.id === id) || FAMILIES[FAMILIES.length - 1];
  function detect(title) {
    const t = String(title || '');
    return FAMILIES.find((f) => f.match.test(t)) || byId('custom');
  }
  const skillList = (family) => Object.entries(family.skills).map(([name, subskills]) => ({ name, subskills: subskills.slice() }));
  const roundList = (family) => family.rounds.map(([kind, name, focus], i) => ({ id: 'r' + (i + 1), kind, name, focus, basis: 'template' }));

  return { FAMILIES, KINDS, byId, detect, skillList, roundList };
})();

if (typeof module !== 'undefined') module.exports = { Roles };
