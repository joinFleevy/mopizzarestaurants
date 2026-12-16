export const franchiseLocales = {
  fr: {
    pageTitle: 'Franchise & Concept | MO PIZZA — Morad Oudia',
    nav: {
      brand: 'MO PIZZA',
      subBrand: 'Morad Oudia',
      concept: 'Concept',
      apply: 'Candidature',
      backToSite: 'Retour au menu'
    },
    hero: {
      title: 'DEVENIR FRANCHISÉ MO PIZZA',
      subtitle:
        'Ouvrez un établissement officiel MO PIZZA dans votre wilaya. Découvrez notre concept architectural signé B.M Architects et déposez votre dossier en ligne.',
      ctaPrimary: 'Déposer ma candidature',
      ctaPdf: 'Télécharger le concept PDF',
      variant1Label: 'Variante 1 · Néon & Ardoise',
      variant2Label: 'Variante 2 · Briques & Bois',
      architectCredit: 'Dossier architectural officiel · B.M Architects (9 pages)'
    },
    network: {
      heading: 'UN RÉSEAU DÉJÀ ACTIF EN ALGÉRIE',
      branches: '5 agences actives : Oran, Alger (Kouba & Sidi Yahia), Batna et Mostaganem.',
      items: [
        {
          title: 'Marque Morad Oudia',
          desc: 'Une identité populaire et immédiatement reconnaissable à travers tout le pays.'
        },
        {
          title: 'Concept architectural B.M Architects',
          desc: 'Deux variantes d’aménagement intérieur prêtes à être déployées dans votre local.'
        },
        {
          title: 'Écosystème MO CLUB & Dispatch',
          desc: 'Fidélité QR, Google Wallet et prise de commande connectée dès l’ouverture.'
        }
      ]
    },
    concept: {
      heading: 'CONCEPT ARCHITECTURAL DES NOUVELLES AGENCES',
      subtitle:
        'Explorez les deux variantes officielles imaginées par B.M Architects pour les nouveaux points de vente MO PIZZA. Cliquez sur une vue pour l’agrandir.',
      pdfBtn: 'Télécharger le dossier complet (PDF)',
      tabs: [
        {
          id: 'v1',
          label: 'Variante 1 · Ardoise & Néon',
          summary:
            'Mur ardoise profond avec néon blanc « mo pizza », plafond orange à poutres apparentes, banquettes moutarde, vélo décoratif lumineux et brique rouge.'
        },
        {
          id: 'v2',
          label: 'Variante 2 · Briques & Bois Rétroéclairé',
          summary:
            'Panneaux muraux bois rétroéclairés face au mur de briques rouges, comptoir ouvert avec écrans menu digitaux et enseigne MO PIZZA.'
        },
        {
          id: 'all',
          label: 'Toutes les vues (8)',
          summary:
            'Les 8 perspectives 3D officielles extraites du dossier B.M Architects (Variante 1 & Variante 2).'
        }
      ],
      zoomHint: 'Agrandir',
      closeModal: 'Fermer',
      prevImage: 'Vue précédente',
      nextImage: 'Vue suivante',
      captions: {
        'v1-1': 'Variante 1 — Mur néon « mo pizza » & coin banquettes',
        'v1-2': 'Variante 1 — Banquettes jaunes & vélo mural lumineux',
        'v1-3': 'Variante 1 — Vue comptoir & écrans menu digitaux',
        'v1-4': 'Variante 1 — Perspective centrale vers le comptoir',
        'v2-1': 'Variante 2 — Mur bois rétroéclairé & mur de briques',
        'v2-2': 'Variante 2 — Perspective salle vers comptoir & mascotte',
        'v2-3': 'Variante 2 — Façade vitrée & coin banquettes brique',
        'v2-4': 'Variante 2 — Détail comptoir caisse & panneaux bois'
      }
    },
    form: {
      heading: 'DOSSIER DE CANDIDATURE FRANCHISE',
      subtitle:
        'Complétez ce formulaire officiel. Chaque dossier est examiné directement par la direction MO PIZZA.',
      requiredNote: 'Les champs marqués * sont obligatoires.',
      sectionInfo: 'Vos informations',
      sectionSituation: 'Votre situation & local',
      fields: {
        lastName: 'Nom',
        lastNamePlaceholder: 'Votre nom',
        firstName: 'Prénom',
        firstNamePlaceholder: 'Votre prénom',
        civility: 'Civilité',
        civilityOptions: ['Mademoiselle', 'Madame', 'Monsieur'],
        birthDate: 'Date de naissance',
        postalAddress: 'Adresse postale',
        postalAddressPlaceholder: 'Rue, quartier, commune',
        city: 'Ville / Wilaya',
        cityPlaceholder: 'Ex : Alger, Oran, Sétif...',
        phone: 'Téléphone',
        phonePlaceholder: '05XX XX XX XX ou +213...',
        email: 'Adresse mail',
        emailPlaceholder: 'vous@exemple.com',
        professionalStatus: 'Situation professionnelle',
        professionalOptions: [
          { value: 'Salarié', label: 'Salarié' },
          { value: 'Entrepreneur', label: 'Entrepreneur' },
          { value: 'Autre', label: 'Autre' }
        ],
        localStatus: 'Situation du local commercial',
        localOptions: [
          {
            value: "Propriétaire d'un local commercial",
            label: "Propriétaire d'un local commercial"
          },
          {
            value: "Locataire d'un local commercial",
            label: "Locataire d'un local commercial"
          },
          {
            value: "En cours d'acquisition d'un local commercial",
            label: "En cours d'acquisition d'un local commercial"
          }
        ],
        surfaceArea: 'Superficie du local commercial',
        surfaceAreaPlaceholder: 'Ex : 120 m²',
        localLocation: 'Emplacement du local commercial',
        localLocationPlaceholder: 'Ex : Artère principale, centre-ville, angle de rue...',
        investmentDzd: "Montant de l'investissement en DA",
        investmentPlaceholder: 'Ex : 15 000 000 DA',
        localPhoto: 'Photo du local (optionnel · JPG, PNG, WebP ou PDF, max 6 Mo)',
        localPhotoBtn: 'Choisir un fichier',
        localPhotoRemove: 'Retirer',
        projectDescription: 'Votre projet',
        projectPlaceholder:
          'Décrivez votre projet en quelques lignes (expérience, ville visée, état du local, calendrier souhaité)...'
      },
      errors: {
        required: 'Ce champ est obligatoire.',
        email: 'Saisissez une adresse e-mail valide (ex : nom@domaine.com).',
        phone: 'Saisissez un numéro valide (ex : 05XX XX XX XX).',
        fileSize: 'Le fichier dépasse la limite de 6 Mo.',
        fileType: 'Format accepté : JPG, PNG, WebP ou PDF.',
        summaryPrefix: 'Vérifiez les champs suivants :'
      },
      submit: 'Envoyer ma candidature',
      submitting: 'Envoi du dossier...',
      success: {
        badge: 'Candidature enregistrée',
        title: 'Dossier transmis à la direction MO PIZZA',
        refLabel: 'Référence dossier',
        subtitle:
          'Notre équipe étudiera votre dossier et votre local, puis vous contactera par téléphone ou par e-mail.',
        newBtn: 'Déposer un autre dossier',
        menuBtn: 'Découvrir la carte'
      }
    },
    footer: {
      followInsta: 'Instagram @mopizza.off',
      followTiktok: 'TikTok @mo.pizza_off',
      copyright: 'MO PIZZA · Morad Oudia'
    }
  },
  ar: {
    pageTitle: 'الفرانشايز والتصميم | MO PIZZA — مراد عودية',
    nav: {
      brand: 'MO PIZZA',
      subBrand: 'مراد عودية',
      concept: 'التصميم',
      apply: 'تقديم طلب',
      backToSite: 'العودة للقائمة'
    },
    hero: {
      title: 'افتح فرع MO PIZZA رسمياً',
      subtitle:
        'كن شريكاً وافتح فرعاً معتمداً لـ MO PIZZA في ولايتك. اكتشف التصميم الداخلي الرسمي من B.M Architects وقدّم ملفك مباشرة عبر الإنترنت.',
      ctaPrimary: 'تقديم طلب الفرانشايز',
      ctaPdf: 'تحميل ملف التصميم PDF',
      variant1Label: 'النموذج 1 · نيون وأردواز',
      variant2Label: 'النموذج 2 · طوب وخشب مضاء',
      architectCredit: 'ملف التصميم المعماري الرسمي · B.M Architects'
    },
    network: {
      heading: 'شبكة مطاعم نشطة في الجزائر',
      branches: '5 فروع مفتوحة حالياً: وهران، الجزائر (القبة وسيدي يحيى)، باتنة ومستغانم.',
      items: [
        {
          title: 'علامة مراد عودية',
          desc: 'علامة محبوبة ومعروفة فوراً لدى الشباب والعائلات في كامل الجزائر.'
        },
        {
          title: 'تصميم معماري جاهز B.M Architects',
          desc: 'نموذجان معتمدان للديكور الداخلي جاهزان للتطبيق في محلك التجاري.'
        },
        {
          title: 'منظومة MO CLUB والطلبات',
          desc: 'برنامج ولاء QR وبطاقة رقمية وإدارة طلبات متصلة منذ اليوم الأول.'
        }
      ]
    },
    concept: {
      heading: 'التصميم المعماري للفروع الجديدة',
      subtitle:
        'تصفح النموذجين الرسميين المصممين من طرف B.M Architects لفروع MO PIZZA الجديدة. اضغط على أي صورة للتكبير.',
      pdfBtn: 'تحميل الملف الكامل (PDF)',
      tabs: [
        {
          id: 'v1',
          label: 'النموذج 1 · أردواز ونيون',
          summary:
            'جدار داكن بشعار نيون أبيض « mo pizza »، سقف برتقالي بعوارض خشبية، أرائك صفراء، دراجة مضيئة وجدار طوب أحمر.'
        },
        {
          id: 'v2',
          label: 'النموذج 2 · طوب وخشب مضاء',
          summary:
            'ألواح خشبية بإضاءة خلفية مقابل جدار طوب أحمر، وكاونتر مفتوح مع شاشات قائمة رقمية وشعار MO PIZZA.'
        },
        {
          id: 'v3_all',
          idOverride: 'all',
          label: 'جميع الصور (8)',
          summary: 'جميع المناظير ثلاثية الأبعاد الرسمية من ملف B.M Architects.'
        }
      ].map((t) => (t.idOverride ? { ...t, id: t.idOverride } : t)),
      zoomHint: 'تكبير',
      closeModal: 'إغلاق',
      prevImage: 'الصورة السابقة',
      nextImage: 'الصورة التالية',
      captions: {
        'v1-1': 'النموذج 1 — جدار النيون « mo pizza » ومنطقة الجلوس',
        'v1-2': 'النموذج 1 — الأرائك الصفراء والدراجة المضيئة',
        'v1-3': 'النموذج 1 — الكاونتر وشاشات القائمة الرقمية',
        'v1-4': 'النموذج 1 — منظور مركزي نحو الكاونتر',
        'v2-1': 'النموذج 2 — الجدار الخشبي المضاء وجدار الطوب',
        'v2-2': 'النموذج 2 — منظور القاعة نحو الكاونتر والشعار',
        'v2-3': 'النموذج 2 — الواجهة الزجاجية ومنطقة الطوب',
        'v2-4': 'النموذج 2 — تفاصيل الكاونتر والألواح الخشبية'
      }
    },
    form: {
      heading: 'استمارة طلب الفرانشايز',
      subtitle: 'املأ هذا الملف الرسمي. تتم مراجعة كل طلب مباشرة من طرف إدارة MO PIZZA.',
      requiredNote: 'الحقول المعلّمة بـ * إجبارية.',
      sectionInfo: 'معلوماتك الشخصية',
      sectionSituation: 'وضعيتك والمحل التجاري',
      fields: {
        lastName: 'اللقب',
        lastNamePlaceholder: 'لقبك',
        firstName: 'الاسم',
        firstNamePlaceholder: 'اسمك',
        civility: 'الصفة',
        civilityOptions: ['Mademoiselle', 'Madame', 'Monsieur'],
        civilityLabels: {
          Mademoiselle: 'آنسة',
          Madame: 'سيدة',
          Monsieur: 'سيد'
        },
        birthDate: 'تاريخ الميلاد',
        postalAddress: 'العنوان البريدي',
        postalAddressPlaceholder: 'الشارع، الحي، البلدية',
        city: 'المدينة / الولاية',
        cityPlaceholder: 'مثال: الجزائر، وهران، سطيف...',
        phone: 'رقم الهاتف',
        phonePlaceholder: '05XX XX XX XX أو +213...',
        email: 'البريد الإلكتروني',
        emailPlaceholder: 'you@example.com',
        professionalStatus: 'الوضعية المهنية',
        professionalOptions: [
          { value: 'Salarié', label: 'موظف / أجير' },
          { value: 'Entrepreneur', label: 'مقاول / صاحب عمل' },
          { value: 'Autre', label: 'أخرى' }
        ],
        localStatus: 'وضعية المحل التجاري',
        localOptions: [
          {
            value: "Propriétaire d'un local commercial",
            label: 'مالك لمحل تجاري'
          },
          {
            value: "Locataire d'un local commercial",
            label: 'مستأجر لمحل تجاري'
          },
          {
            value: "En cours d'acquisition d'un local commercial",
            label: 'في طور اقتناء محل تجاري'
          }
        ],
        surfaceArea: 'مساحة المحل التجاري',
        surfaceAreaPlaceholder: 'مثال: 120 م²',
        localLocation: 'موقع المحل التجاري',
        localLocationPlaceholder: 'مثال: شارع رئيسي، وسط المدينة، زاوية...',
        investmentDzd: 'قيمة الاستثمار بالدينار الجزائري',
        investmentPlaceholder: 'مثال: 15 000 000 دج',
        localPhoto: 'صورة المحل (اختياري · JPG, PNG, WebP أو PDF، بحد أقصى 6 ميغابايت)',
        localPhotoBtn: 'اختيار ملف',
        localPhotoRemove: 'إزالة',
        projectDescription: 'تفاصيل مشروعك',
        projectPlaceholder: 'صف مشروعك باختصار (الخبرة، المدينة المستهدفة، حالة المحل، الموعد المقترح)...'
      },
      errors: {
        required: 'هذا الحقل مطلوب.',
        email: 'أدخل بريداً إلكترونياً صحيحاً.',
        phone: 'أدخل رقم هاتف صحيح.',
        fileSize: 'حجم الملف يتجاوز 6 ميغابايت.',
        fileType: 'الصيغ المقبولة: JPG, PNG, WebP أو PDF.',
        summaryPrefix: 'يرجى التحقق من الحقول التالية:'
      },
      submit: 'إرسال طلب الفرانشايز',
      submitting: 'جاري إرسال الملف...',
      success: {
        badge: 'تم تسجيل الطلب',
        title: 'تم إرسال ملفك إلى إدارة MO PIZZA',
        refLabel: 'رقم الملف',
        subtitle: 'سيقوم فريقنا بدراسة ملفك ومعطيات المحل والتواصل معك عبر الهاتف أو البريد الإلكتروني.',
        newBtn: 'إرسال طلب آخر',
        menuBtn: 'تصفح القائمة'
      }
    },
    footer: {
      followInsta: 'إنستغرام @mopizza.off',
      followTiktok: 'تيك توك @mo.pizza_off',
      copyright: 'MO PIZZA · مراد عودية'
    }
  },
  en: {
    pageTitle: 'Franchise & Concept | MO PIZZA — Morad Oudia',
    nav: {
      brand: 'MO PIZZA',
      subBrand: 'Morad Oudia',
      concept: 'Concept',
      apply: 'Apply',
      backToSite: 'Back to Menu'
    },
    hero: {
      title: 'BECOME A MO PIZZA FRANCHISEE',
      subtitle:
        'Open an official MO PIZZA branch in your city. Explore our turnkey architectural concept by B.M Architects and submit your application online.',
      ctaPrimary: 'Submit Application',
      ctaPdf: 'Download Concept PDF',
      variant1Label: 'Variant 1 · Neon & Slate',
      variant2Label: 'Variant 2 · Brick & Backlit Wood',
      architectCredit: 'Official architectural dossier · B.M Architects (9 pages)'
    },
    network: {
      heading: 'AN ACTIVE NETWORK ACROSS ALGERIA',
      branches: '5 active branches: Oran, Algiers (Kouba & Sidi Yahia), Batna, and Mostaganem.',
      items: [
        {
          title: 'Morad Oudia Brand',
          desc: 'A beloved, instantly recognizable brand across Algeria.'
        },
        {
          title: 'B.M Architects Store Concept',
          desc: 'Two official interior design variants ready to deploy in your commercial space.'
        },
        {
          title: 'MO CLUB & Dispatch System',
          desc: 'QR loyalty, Google Wallet pass, and live branch order dispatch from day one.'
        }
      ]
    },
    concept: {
      heading: 'ARCHITECTURAL CONCEPT FOR NEW BRANCHES',
      subtitle:
        'Explore the two official interior variants designed by B.M Architects for new MO PIZZA locations. Click any render to inspect.',
      pdfBtn: 'Download Full Dossier (PDF)',
      tabs: [
        {
          id: 'v1',
          label: 'Variant 1 · Slate & Neon',
          summary:
            'Deep slate wall with white "mo pizza" neon, timber-beamed orange ceiling, mustard diner booths, illuminated wall bicycle, and red brick.'
        },
        {
          id: 'v2',
          label: 'Variant 2 · Brick & Backlit Wood',
          summary:
            'Backlit wooden architectural wall panels opposite exposed red brick, open pizza counter with digital menu screens and MO PIZZA emblem.'
        },
        {
          id: 'all',
          label: 'All Views (8)',
          summary: 'All 8 official 3D perspectives from the B.M Architects dossier.'
        }
      ],
      zoomHint: 'Expand',
      closeModal: 'Close',
      prevImage: 'Previous view',
      nextImage: 'Next view',
      captions: {
        'v1-1': 'Variant 1 — "mo pizza" neon wall & booth seating',
        'v1-2': 'Variant 1 — Mustard booths & illuminated wall bike',
        'v1-3': 'Variant 1 — Counter view & digital menu boards',
        'v1-4': 'Variant 1 — Central perspective toward counter',
        'v2-1': 'Variant 2 — Backlit wood paneling & brick wall',
        'v2-2': 'Variant 2 — Dining hall perspective toward counter',
        'v2-3': 'Variant 2 — Storefront glazing & brick booth zone',
        'v2-4': 'Variant 2 — Counter detail & backlit wood panels'
      }
    },
    form: {
      heading: 'FRANCHISE APPLICATION FORM',
      subtitle:
        'Complete this official application. Every submission is reviewed directly by MO PIZZA management.',
      requiredNote: 'Fields marked * are required.',
      sectionInfo: 'Your Information',
      sectionSituation: 'Your Situation & Premises',
      fields: {
        lastName: 'Last Name',
        lastNamePlaceholder: 'Your last name',
        firstName: 'First Name',
        firstNamePlaceholder: 'Your first name',
        civility: 'Title',
        civilityOptions: ['Mademoiselle', 'Madame', 'Monsieur'],
        civilityLabels: {
          Mademoiselle: 'Ms.',
          Madame: 'Mrs.',
          Monsieur: 'Mr.'
        },
        birthDate: 'Date of Birth',
        postalAddress: 'Postal Address',
        postalAddressPlaceholder: 'Street, neighborhood, municipality',
        city: 'City / Wilaya',
        cityPlaceholder: 'e.g. Algiers, Oran, Setif...',
        phone: 'Phone Number',
        phonePlaceholder: '05XX XX XX XX or +213...',
        email: 'Email Address',
        emailPlaceholder: 'you@example.com',
        professionalStatus: 'Professional Status',
        professionalOptions: [
          { value: 'Salarié', label: 'Employee' },
          { value: 'Entrepreneur', label: 'Entrepreneur' },
          { value: 'Autre', label: 'Other' }
        ],
        localStatus: 'Commercial Space Status',
        localOptions: [
          {
            value: "Propriétaire d'un local commercial",
            label: 'Owner of a commercial space'
          },
          {
            value: "Locataire d'un local commercial",
            label: 'Tenant of a commercial space'
          },
          {
            value: "En cours d'acquisition d'un local commercial",
            label: 'In process of acquiring a commercial space'
          }
        ],
        surfaceArea: 'Commercial Space Area',
        surfaceAreaPlaceholder: 'e.g. 120 m²',
        localLocation: 'Commercial Space Location',
        localLocationPlaceholder: 'e.g. Main avenue, city center, corner lot...',
        investmentDzd: 'Investment Amount (DZD)',
        investmentPlaceholder: 'e.g. 15 000 000 DZD',
        localPhoto: 'Photo of Premises (optional · JPG, PNG, WebP or PDF, max 6 MB)',
        localPhotoBtn: 'Choose file',
        localPhotoRemove: 'Remove',
        projectDescription: 'Your Project',
        projectPlaceholder:
          'Describe your project briefly (experience, target city, space condition, desired timeline)...'
      },
      errors: {
        required: 'This field is required.',
        email: 'Enter a valid email address (e.g. name@domain.com).',
        phone: 'Enter a valid phone number (e.g. 05XX XX XX XX).',
        fileSize: 'File exceeds the 6 MB limit.',
        fileType: 'Accepted formats: JPG, PNG, WebP, or PDF.',
        summaryPrefix: 'Please check the following fields:'
      },
      submit: 'Submit Application',
      submitting: 'Submitting...',
      success: {
        badge: 'Application Received',
        title: 'Application sent to MO PIZZA HQ',
        refLabel: 'Reference ID',
        subtitle:
          'Our team will review your profile and premises details and contact you by phone or email.',
        newBtn: 'Submit another application',
        menuBtn: 'Explore the Menu'
      }
    },
    footer: {
      followInsta: 'Instagram @mopizza.off',
      followTiktok: 'TikTok @mo.pizza_off',
      copyright: 'MO PIZZA · Morad Oudia'
    }
  }
};
