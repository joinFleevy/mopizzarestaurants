export const adminLocales = {
  fr: {
    portalSub: 'Portail Agences & HQ',
    soundOn: 'Son ON',
    soundOff: 'Son OFF',
    testBtn: 'Tester',
    enableAlerts: 'Activer alertes PC',
    logout: 'Déconnexion',
    audioLockedBanner:
      'Son mis en pause par le navigateur — cliquez pour activer la sonnerie de caisse.',
    unlockAudioBtn: 'Activer le son',
    loginTitle: 'Connexion Agence',
    loginSubtitle: 'Accès réservé aux équipes MO PIZZA.',
    usernameLabel: 'Identifiant',
    passwordLabel: 'Mot de passe',
    loginBtn: 'Ouvrir le poste',
    loggingIn: 'Connexion...',
    tabs: {
      orders: 'Commandes',
      club: 'Caisse MO CLUB',
      customers: 'Clients',
      franchises: 'Franchises',
      push: 'Push Wallet',
      team: 'Équipe (6)'
    },
    refresh: 'Actualiser',
    allBranches: 'Toutes (5)',
    kpi: {
      pending: 'À appeler',
      active: 'Appel / Livraison',
      completed: 'Terminées (24h)',
      revenue: 'Total (24h)'
    },
    queues: {
      pendingTitle: "En attente d'appel",
      emptyPending: "Aucune commande en attente d'appel pour le moment.",
      callingTitle: 'Appel en cours',
      acceptedTitle: 'Acceptées / En livraison',
      historyTitle: 'Historique des dernières 24h'
    },
    actions: {
      callInProgress: 'Appel en cours',
      accept: 'Accepter',
      acceptOrder: 'Accepter la commande',
      reject: 'Refuser',
      cancel: 'Annuler',
      backToPending: 'Remettre en attente',
      complete: 'Terminée / Payée',
      reasonLabel: 'Motif :',
      copy: 'Copier',
      copied: 'Copié'
    },
    franchises: {
      title: 'Candidatures Franchise',
      searchPlaceholder: 'Nom, ville, code FR-..., téléphone ou e-mail',
      allStatuses: 'Toutes',
      statuses: {
        new: 'Nouvelle',
        reviewing: 'En étude',
        interview: 'Entretien',
        approved: 'Approuvée',
        rejected: 'Refusée'
      },
      kpi: {
        newCount: 'Nouvelles',
        reviewingCount: 'En étude',
        interviewCount: 'Entretien',
        total: 'Total dossiers'
      },
      empty: 'Aucune candidature franchise pour ce filtre.',
      surface: 'Superficie',
      investment: 'Investissement',
      location: 'Emplacement',
      project: 'Projet',
      viewPhoto: 'Voir photo du local',
      notesLabel: 'Notes HQ',
      notesPlaceholder: 'Notes internes (appel effectué, visite prévue...)',
      saveBtn: 'Enregistrer',
      savingBtn: 'Enregistrement...',
      savedToast: 'Dossier mis à jour.'
    },
    scanner: {
      title: 'Caisse MO CLUB',
      subtitle: 'Scannez la carte QR du client ou saisissez son numéro / code MO-...',
      activeBranch: 'Agence active',
      searchPlaceholder: 'Code MO-... ou 05/06/07...',
      searchBtn: 'Chercher',
      scanBtn: 'Scanner QR',
      stopScanBtn: 'Arrêter caméra',
      amountLabel: 'Montant commande (DA)',
      addPointsBtn: 'Ajouter les points',
      redeemClassic: 'Offrir Pizza Classique',
      redeemVip: 'Offrir Pizza VIP',
      recentHistory: 'Dernières opérations'
    },
    customers: {
      allBranches: 'Toutes (5)',
      searchPlaceholder: 'Nom, téléphone (05XX...), code MO-... ou quartier',
      segments: {
        all: 'Tous',
        club: 'MO CLUB',
        non_club: 'Sans carte',
        reward_ready: 'Éligibles'
      },
      sorts: {
        recent: 'Activité récente',
        spent: 'Total dépensé',
        points: 'Points MO CLUB',
        orders: 'Nb commandes'
      },
      kpi: {
        total: 'Clients uniques',
        members: 'Membres MO CLUB',
        rewardReady: 'Prêts pour cadeau',
        revenue: 'CA Livré'
      },
      empty: 'Aucun client ne correspond à cette recherche.'
    },
    push: {
      title: 'Push Google Wallet HQ',
      subtitle:
        'Diffusez une annonce directement sur l’écran verrouillé de tous les clients ayant enregistré la carte MO CLUB dans Google Wallet.',
      classLabel: 'Classe active',
      quotaLabel: 'Pushs 24h',
      quotaHint: 'Limite Google Wallet : 3 notifications push par 24h.',
      presetsLabel: 'Modèles rapides (Démo)',
      presets: [
        {
          id: 'double_pts',
          label: 'Points x2 ce soir',
          header: 'Ce soir : Points MO CLUB x2 !',
          body: 'Commandez ou passez en agence avant minuit pour doubler vos points MO CLUB sur toutes les pizzas.'
        },
        {
          id: 'morad_visit',
          label: 'Morad Oudia en agence',
          header: 'Morad Oudia vous attend à Oran !',
          body: 'Passez à l’agence Akid Lotfi ce soir à 20h et scannez votre carte MO CLUB.'
        },
        {
          id: 'new_vip',
          label: 'Nouvelle Pizza VIP',
          header: 'Nouvelle Pizza VIP disponible !',
          body: 'Découvrez notre nouvelle création en agence ou commandez en livraison dès maintenant.'
        }
      ],
      headerLabel: 'Titre de la notification',
      headerPlaceholder: 'Ex : Ce soir : Points MO CLUB x2 !',
      bodyLabel: 'Message',
      bodyPlaceholder: 'Ex : Passez en agence ou commandez avant minuit...',
      notifyLabel: 'Envoyer une notification sur l’écran verrouillé (TEXT_AND_NOTIFY)',
      notifyHint: 'Décochez pour ajouter le message au dos de la carte sans réveiller le téléphone.',
      previewLabel: 'Aperçu écran verrouillé Android',
      previewApp: 'Google Wallet · MO PIZZA',
      previewNow: 'Maintenant',
      previewEmptyHeader: 'Titre de votre annonce',
      previewEmptyBody: 'Le texte de votre notification apparaîtra ici en direct.',
      sendBtn: 'Préparer l’envoi',
      confirmPrompt: 'Confirmer l’envoi à tous les détenteurs de la carte MO CLUB ?',
      confirmBtn: 'Confirmer & Envoyer',
      cancelBtn: 'Annuler',
      sendingBtn: 'Envoi...',
      sentToast: 'Notification envoyée à Google Wallet !',
      historyTitle: 'Dernières diffusions envoyées',
      historyEmpty: 'Aucune diffusion envoyée sur cette classe pour le moment.',
      typePush: 'Push + Carte',
      typeSilent: 'Carte seule'
    }
  },
  ar: {
    portalSub: 'بوابة الفروع والإدارة',
    soundOn: 'الصوت مفعّل',
    soundOff: 'الصوت مكتوم',
    testBtn: 'تجربة',
    enableAlerts: 'تفعيل تنبيهات الحاسوب',
    logout: 'خروج',
    audioLockedBanner: 'تم إيقاف الصوت مؤقتاً من المتصفح — اضغط لتفعيل رنين الصندوق.',
    unlockAudioBtn: 'تفعيل الصوت',
    loginTitle: 'دخول الفرع',
    loginSubtitle: 'دخول مخصص لفرق عمل MO PIZZA.',
    usernameLabel: 'اسم المستخدم',
    passwordLabel: 'كلمة المرور',
    loginBtn: 'فتح الحساب',
    loggingIn: 'جاري الدخول...',
    tabs: {
      orders: 'الطلبات',
      club: 'صندوق MO CLUB',
      customers: 'الزبائن',
      franchises: 'الفرانشايز',
      push: 'إشعارات Wallet',
      team: 'الفريق (6)'
    },
    refresh: 'تحديث',
    allBranches: 'الكل (5)',
    kpi: {
      pending: 'بانتظار الاتصال',
      active: 'اتصال / توصيل',
      completed: 'مكتملة (24سا)',
      revenue: 'الإجمالي (24سا)'
    },
    queues: {
      pendingTitle: 'طلبات بانتظار الاتصال',
      emptyPending: 'لا توجد طلبات بانتظار الاتصال حالياً.',
      callingTitle: 'جاري الاتصال',
      acceptedTitle: 'مقبولة / قيد التوصيل',
      historyTitle: 'سجل آخر 24 ساعة'
    },
    actions: {
      callInProgress: 'جاري الاتصال',
      accept: 'قبول',
      acceptOrder: 'قبول الطلب',
      reject: 'رفض',
      cancel: 'إلغاء',
      backToPending: 'إعادة للانتظار',
      complete: 'مكتمل / مدفوع',
      reasonLabel: 'السبب :',
      copy: 'نسخ',
      copied: 'تم النسخ'
    },
    franchises: {
      title: 'طلبات الفرانشايز',
      searchPlaceholder: 'الاسم، المدينة، رمز FR-...، الهاتف أو البريد',
      allStatuses: 'الكل',
      statuses: {
        new: 'جديد',
        reviewing: 'قيد الدراسة',
        interview: 'مقابلة',
        approved: 'مقبول',
        rejected: 'مرفوض'
      },
      kpi: {
        newCount: 'جديدة',
        reviewingCount: 'قيد الدراسة',
        interviewCount: 'مقابلة',
        total: 'إجمالي الملفات'
      },
      empty: 'لا توجد طلبات فرانشايز مطابقة.',
      surface: 'المساحة',
      investment: 'الاستثمار',
      location: 'الموقع',
      project: 'المشروع',
      viewPhoto: 'عرض صورة المحل',
      notesLabel: 'ملاحظات الإدارة',
      notesPlaceholder: 'ملاحظات داخلية (تم الاتصال، موعد الزيارة...)',
      saveBtn: 'حفظ',
      savingBtn: 'جاري الحفظ...',
      savedToast: 'تم تحديث الملف.'
    },
    scanner: {
      title: 'صندوق MO CLUB',
      subtitle: 'امسح رمز QR الخاص بالزبون أو أدخل رقمه / رمز MO-...',
      activeBranch: 'الفرع النشط',
      searchPlaceholder: 'رمز MO-... أو 05/06/07...',
      searchBtn: 'بحث',
      scanBtn: 'مسح QR',
      stopScanBtn: 'إيقاف الكاميرا',
      amountLabel: 'مبلغ الطلب (دج)',
      addPointsBtn: 'إضافة النقاط',
      redeemClassic: 'إهداء بيتزا كلاسيك',
      redeemVip: 'إهداء بيتزا VIP',
      recentHistory: 'آخر العمليات'
    },
    customers: {
      allBranches: 'الكل (5)',
      searchPlaceholder: 'الاسم، الهاتف (05XX...)، رمز MO-... أو الحي',
      segments: {
        all: 'الكل',
        club: 'MO CLUB',
        non_club: 'بدون بطاقة',
        reward_ready: 'مؤهل للهدية'
      },
      sorts: {
        recent: 'النشاط الأخير',
        spent: 'إجمالي الإنفاق',
        points: 'نقاط MO CLUB',
        orders: 'عدد الطلبات'
      },
      kpi: {
        total: 'إجمالي الزبائن',
        members: 'أعضاء MO CLUB',
        rewardReady: 'جاهز للهدية',
        revenue: 'إجمالي التوصيل'
      },
      empty: 'لا يوجد زبائن مطابقون لهذا البحث.'
    },
    push: {
      title: 'إشعارات Google Wallet للإدارة',
      subtitle:
        'أرسل إعلاناً مباشرة إلى شاشة قفل الهاتف لكل زبون حفظ بطاقة MO CLUB في Google Wallet.',
      classLabel: 'الفئة النشطة',
      quotaLabel: 'إشعارات 24 سا',
      quotaHint: 'حد Google Wallet: بحد أقصى 3 إشعارات خلال 24 ساعة.',
      presetsLabel: 'نماذج سريعة (للتجربة)',
      presets: [
        {
          id: 'double_pts',
          label: 'نقاط مضاعفة الليلة',
          header: 'الليلة: نقاط MO CLUB ×2 !',
          body: 'اطلب عبر الموقع أو تفضل للفرع قبل منتصف الليل لمضاعفة نقاطك على جميع البيتزا.'
        },
        {
          id: 'morad_visit',
          label: 'مراد عودية في الفرع',
          header: 'مراد عودية في انتظاركم بوهران !',
          body: 'زورونا في فرع عقيد لطفي الليلة على الساعة 20:00 وامسحوا بطاقة MO CLUB.'
        },
        {
          id: 'new_vip',
          label: 'بيتزا VIP جديدة',
          header: 'بيتزا VIP جديدة متوفرة الآن !',
          body: 'اكتشفوا وصفتنا الجديدة في الفرع أو اطلبوا التوصيل مباشرة.'
        }
      ],
      headerLabel: 'عنوان الإشعار',
      headerPlaceholder: 'مثال: الليلة نقاط MO CLUB ×2 !',
      bodyLabel: 'نص الرسالة',
      bodyPlaceholder: 'مثال: اطلب أو تفضل للفرع قبل منتصف الليل...',
      notifyLabel: 'إرسال إشعار على شاشة القفل (TEXT_AND_NOTIFY)',
      notifyHint: 'ألغِ التحديد لإضافة الرسالة داخل البطاقة فقط بدون تنبيه.',
      previewLabel: 'معاينة شاشة قفل أندرويد',
      previewApp: 'Google Wallet · MO PIZZA',
      previewNow: 'الآن',
      previewEmptyHeader: 'عنوان الإعلان',
      previewEmptyBody: 'سيظهر نص الإشعار هنا مباشرة قبل الإرسال.',
      sendBtn: 'تجهيز الإرسال',
      confirmPrompt: 'تأكيد الإرسال لجميع حاملي بطاقة MO CLUB؟',
      confirmBtn: 'تأكيد وإرسال',
      cancelBtn: 'إلغاء',
      sendingBtn: 'جاري الإرسال...',
      sentToast: 'تم إرسال الإشعار عبر Google Wallet !',
      historyTitle: 'آخر الإشعارات المرسلة',
      historyEmpty: 'لم يتم إرسال أي إشعار عام لهذه الفئة بعد.',
      typePush: 'إشعار + بطاقة',
      typeSilent: 'داخل البطاقة فقط'
    }
  }
};
