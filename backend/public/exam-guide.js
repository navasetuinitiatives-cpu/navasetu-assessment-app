/* Entrance exams, from the NavaSetu UG Entrance Examination Guide (verified June 2026). Always confirm dates on the official site.
   el: 'ANY' or the streams (PCM, PCB, PCMB, COMM, COM, ARTS) allowed. careers: career-path ids from the detailed report. */
(function (g) {
  const A = 'ANY', S = ['PCM', 'PCMB'], B = ['PCB', 'PCMB'], SC = ['PCM', 'PCB', 'PCMB'];
  const X = [
    { id: 'neet', n: 'NEET-UG', el: B, c: ['doc', 'dent', 'allied', 'agri', 'nursing', 'ayush', 'vet'], w: 'Apply Feb-Mar · Exam May', u: 'https://neet.nta.nic.in', t: 'The route to MBBS, BDS, AYUSH and veterinary seats, also used for BSc Nursing at some institutes. Biology is needed; Maths is not.' },
    { id: 'jeem', n: 'JEE Main', el: S, c: ['mech', 'elec', 'civil', 'swe', 'ds', 'cyb', 'archi', 'aero', 'chemeng', 'biomed'], w: 'Apply Oct-Nov and Jan-Feb · Exam Jan and Apr', u: 'https://jeemain.nta.nic.in', t: 'NITs, IIITs and other centrally funded institutes. Six attempts over three years.' },
    { id: 'jeea', n: 'JEE Advanced', el: S, c: ['mech', 'elec', 'civil', 'swe', 'ds', 'aero', 'chemeng', 'biomed'], w: 'Apply Apr-May · Exam June', u: 'https://jeeadv.ac.in', t: 'The IITs. Only two attempts, in two consecutive years.' },
    { id: 'bits', n: 'BITSAT', el: S, c: ['mech', 'elec', 'civil', 'swe', 'ds', 'cyb', 'allied', 'aero', 'chemeng', 'biomed'], w: 'Apply Jan-Mar · Exam May-June', u: 'https://admissions.bits-pilani.ac.in', t: 'BITS Pilani, Goa and Hyderabad. All seats on merit.' },
    { id: 'vit', n: 'VITEEE', el: SC, c: ['mech', 'elec', 'civil', 'swe', 'ds', 'cyb', 'bio', 'aero', 'chemeng', 'biomed'], w: 'Apply Nov-Mar · Exam Apr-May', u: 'https://vit.ac.in', t: 'Choose the Maths slot for engineering or the Biology slot for biotech.' },
    { id: 'srm', n: 'SRMJEEE', el: SC, c: ['mech', 'elec', 'civil', 'swe', 'ds', 'cyb', 'bio', 'aero', 'chemeng', 'biomed'], w: 'Apply Oct-Jun · Exam Apr-Jul (pick your slot)', u: 'https://www.srmist.edu.in', t: 'No negative marking and flexible exam dates.' },
    { id: 'nata', n: 'NATA / JEE Main Paper 2', el: S, c: ['archi'], w: 'Apply Feb-Jun · Exam Apr-Aug', u: 'https://nata.in', t: 'B.Arch needs Physics, Chemistry and Maths in Class 12.' },
    { id: 'nest', n: 'NEST', el: SC, c: ['bio', 'agri', 'puresci'], w: 'Apply Jan-Apr · Exam June', u: 'https://www.nestexam.in', t: '5-year integrated MSc at NISER and UM-DAE CEBS, a strong research route.' },
    { id: 'iat', n: 'IISER Aptitude Test', el: SC, c: ['bio', 'agri', 'puresci'], w: 'Apply Mar-Apr · Exam June', u: 'https://www.iiseradmission.in', t: '5-year BS-MS at the IISERs. Also open through a top JEE Advanced rank.' },
    { id: 'cuet', n: 'CUET-UG', el: A, c: ['psy', 'social', 'teach', 'econ', 'journ', 'mark', 'film', 'sport', 'agri', 'bio', 'mgmt', 'bank', 'hr', 'law', 'swe', 'civils', 'police', 'hospadmin', 'aviation', 'pharm', 'lang', 'heritage', 'puresci'], w: 'Apply Jan-Feb · Exam May-June', u: 'https://cuet.nta.nic.in', t: 'Central and many state universities. Choose papers that match the course you want.' },
    { id: 'nda', n: 'NDA (UPSC)', el: A, c: ['defence'], w: 'Apply Dec-Jan and May-Jun · Exam Apr and Sep', u: 'https://www.upsc.gov.in', t: 'Army wing takes any stream. Navy and Air Force wings need Physics and Maths. Open to men and women.' },
    { id: 'tes', n: 'Army TES (Technical Entry Scheme)', el: S, c: ['defence'], w: 'Check the official notice each year', u: 'https://joinindianarmy.nic.in', t: 'After Class 12 with Physics, Chemistry and Maths and a JEE Main score. Engineering training at the academy, then a commission as an Army officer. After graduation the routes are CDS, AFCAT and, for law graduates, the JAG entry.' },
    { id: 'ipmi', n: 'IPMAT Indore', el: A, c: ['mgmt', 'bank', 'hr', 'econ', 'mark'], w: 'Apply Feb-Mar · Exam May', u: 'https://iimidr.ac.in', t: '5-year IPM at IIM Indore and four other IIMs. Maths is not required in Class 12, but the quant section is tough.' },
    { id: 'ipmr', n: 'IPMAT Rohtak', el: A, c: ['mgmt', 'bank', 'hr', 'econ', 'mark'], w: 'Apply Feb-Mar · Exam May', u: 'https://www.iimrohtak.ac.in', t: 'IIM Rohtak only. Separate application from IPMAT Indore.' },
    { id: 'jip', n: 'JIPMAT', el: A, c: ['mgmt', 'bank', 'hr', 'econ', 'mark'], w: 'Apply Mar-Apr · Exam May-June', u: 'https://exams.nta.ac.in', t: 'IIM Bodh Gaya and IIM Jammu, run by NTA.' },
    { id: 'npat', n: 'NMIMS NPAT', el: A, c: ['mgmt', 'bank', 'hr', 'econ', 'mark', 'aviation', 'hospadmin'], w: 'Apply Jan-May · Exam Feb-May', u: 'https://npat.nmims.edu', t: 'Up to 3 attempts, best score counts. No negative marking.' },
    { id: 'set', n: 'Symbiosis SET', el: A, c: ['mgmt', 'bank', 'hr', 'swe', 'econ', 'mark', 'aviation', 'hospadmin'], w: 'Apply Dec-Apr · Exam May', u: 'https://www.set-test.org', t: 'BBA, BCA and Economics at Symbiosis. An interview follows the test.' },
    { id: 'ipu', n: 'IPU CET (BBA)', el: A, c: ['mgmt', 'bank', 'hr', 'mark', 'aviation', 'hospadmin'], w: 'Apply Mar-Apr · Exam Apr-May', u: 'https://ipu.admissions.nic.in', t: 'BBA at GGSIPU colleges in Delhi-NCR. Defence wards get a 5% category.' },
    { id: 'ugat', n: 'AIMA UGAT', el: A, c: ['mgmt', 'hr', 'hotel', 'swe', 'mark', 'aviation', 'hospadmin'], w: 'Apply Feb-Jun · Exam June-July', u: 'https://www.aima.in', t: 'BBA, BCA, BHM and integrated MBA at 33+ institutes. Paper-based.' },
    { id: 'christ', n: 'Christ University Entrance', el: A, c: ['mgmt', 'bank', 'hotel', 'econ', 'mark', 'aviation', 'hospadmin'], w: 'Apply Oct-May · Exam Nov-May', u: 'https://christuniversity.in', t: 'Multiple sessions. A personal interview follows.' },
    { id: 'caf', n: 'CA Foundation (ICAI)', el: A, c: ['ca', 'bank'], w: 'Register any time · Exam Jan, May, Sep', u: 'https://www.icai.org', t: 'No stream restriction. You can register from Class X onwards.' },
    { id: 'cma', n: 'CMA Foundation (ICMAI)', el: A, c: ['ca', 'cs', 'bank'], w: 'Register any time · Exam Dec and Jun', u: 'https://icmai.in', t: 'Cost and management accountancy. Open to every stream.' },
    { id: 'cseet', n: 'CSEET (ICSI)', el: A, c: ['cs', 'law', 'ca'], w: 'Register any time · Exam Jan and Jul', u: 'https://www.icsi.edu', t: 'Entry test for the Company Secretary course. Open to every stream.' },
    { id: 'isi', n: 'ISI Admission Test', el: SC, c: ['puresci', 'econ', 'ds'], w: 'Apply Feb-Apr · Exam May', u: 'https://www.isical.ac.in', t: 'BSc Statistics and Mathematics at ISI Kolkata, Delhi and Bengaluru.' },
    { id: 'cmi', n: 'CMI Entrance Examination', el: SC, c: ['puresci'], w: 'Apply Apr-May · Exam May-June', u: 'https://www.cmi.ac.in', t: 'BSc Mathematics at the Chennai Mathematical Institute.' },
    { id: 'tiss', n: 'TISS entrance (BSW)', el: A, c: ['social'], w: 'Apply Feb-Mar · Exam Apr-May', u: 'https://tiss.edu', t: 'Bachelor of Social Work at TISS. CUET-UG is the route to most other social work courses.' },
    { id: 'clat', n: 'CLAT', el: A, c: ['law', 'civils'], w: 'Apply Aug-Oct · Exam Dec', u: 'https://consortiumofnlus.ac.in', t: '24 National Law Universities. No prior law knowledge needed.' },
    { id: 'ailet', n: 'AILET', el: A, c: ['law', 'civils'], w: 'Apply Aug-Nov · Exam Dec', u: 'https://nationallawuniversitydelhi.in', t: 'National Law University Delhi only. It is not part of CLAT.' },
    { id: 'ail', n: 'AIL LAT (Army Institute of Law)', el: A, c: ['law'], w: 'Apply Mar-Jun · Exam July', u: 'https://www.ail.ac.in', t: 'Mohali. Most seats are for Army wards.' },
    { id: 'nchm', n: 'NCHM JEE', el: A, c: ['hotel'], w: 'Apply Jan-Mar · Exam April', u: 'https://exams.nta.nic.in/nchm-jee/', t: 'Hotel management at 90+ IHMs. Only English is needed in Class 12.' },
    { id: 'nift', n: 'NIFT (NIFTEE)', el: A, c: ['design'], w: 'Apply December · Exam Feb and Apr', u: 'https://nift.ac.in', t: 'B.Des is open to every stream. B.F.Tech needs Maths in Class 12.' },
    { id: 'nid', n: 'NID DAT', el: A, c: ['design', 'film'], w: 'Apply Oct-Dec · Prelims Jan-Feb, Mains Mar-Apr', u: 'https://admissions.nid.edu', t: 'Tests design thinking and drawing, not rote learning.' },
    { id: 'uceed', n: 'UCEED', el: A, c: ['design'], w: 'Apply Oct-Nov · Exam January', u: 'https://www.uceed.iitb.ac.in', t: 'B.Des at the IITs. IIT Guwahati and IIT Roorkee need Maths. Two attempts only.' },
    { id: 'fddi', n: 'FDDI AIST', el: A, c: ['design'], w: 'Apply Mar-May · Exam June', u: 'https://fddiindia.com', t: 'Footwear, fashion and retail design at 11 campuses. A good safety option.' }
  ];
  const ok = (x, stream) => x.el === A || x.el.includes(stream);
  g.NSEXAMS = {
    all: X, ok,
    // exams a student of this stream can sit; optional career id narrows the list
    forStream: (stream, pid) => X.filter(x => ok(x, stream) && (!pid || x.c.includes(pid))),
    // Class VIII-X: exams that need a particular stream, and any that are open to all
    forCareer: pid => X.filter(x => x.c.includes(pid)),
    needs: x => x.el === A ? 'Open to every stream' : 'Needs ' + ({ PCM: 'PCM', PCB: 'PCB', PCMB: 'PCMB' }[x.el.join()] || (x.el.join() === 'PCM,PCMB' ? 'PCM (Maths)' : x.el.join() === 'PCB,PCMB' ? 'PCB (Biology)' : 'Science (PCM or PCB)'))
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.NSEXAMS;
})(typeof window !== 'undefined' ? window : globalThis);
