/* ==========================================================================
   HANJEC BIZON — Demo Data & Configuration Store
   NOTE: All metrics and bounding boxes in this frontend prototype are
   clearly labelled sample/placeholder data ready for Python/OpenCV/YOLO.
   ========================================================================== */

window.HB_DATA = {
  statsByRange: {
    today: {
      objects: { value: '12,450', trend: '↑ +12%' },
      vehicles: { value: '3,210', trend: '↑ +8%' },
      animals: { value: '842', trend: '↑ +6%' },
      people: { value: '7,398', trend: '↑ +14%' },
      avgConfidence: '96.4%',
      uptime: '99.92%',
      alerts: '14',
      latency: '33 ms'
    },
    week: {
      objects: { value: '84,290', trend: '↑ +19%' },
      vehicles: { value: '21,640', trend: '↑ +11%' },
      animals: { value: '5,128', trend: '↑ +9%' },
      people: { value: '51,480', trend: '↑ +17%' },
      avgConfidence: '95.8%',
      uptime: '99.89%',
      alerts: '82',
      latency: '35 ms'
    },
    month: {
      objects: { value: '348,910', trend: '↑ +24%' },
      vehicles: { value: '89,320', trend: '↑ +16%' },
      animals: { value: '19,440', trend: '↑ +10%' },
      people: { value: '216,750', trend: '↑ +21%' },
      avgConfidence: '96.1%',
      uptime: '99.94%',
      alerts: '312',
      latency: '32 ms'
    }
  },

  features: [
    { id: 'object', label: 'Object\nDetection', icon: 'cube', targetPage: 'detection', category: 'general' },
    { id: 'vehicle', label: 'Vehicle\nRecognition', icon: 'car', targetPage: 'detection', category: 'vehicles' },
    { id: 'animal', label: 'Animal\nDetection', icon: 'paw', targetPage: 'detection', category: 'animals' },
    { id: 'cctv', label: 'CCTV\nMonitoring', icon: 'cctv', targetPage: 'detection', source: 'cctv' },
    { id: 'mobile', label: 'Mobile\nCamera', icon: 'smartphone', targetPage: 'detection', source: 'mobile' },
    { id: 'webcam', label: 'Webcam', icon: 'webcam', targetPage: 'detection', source: 'webcam' },
    { id: 'analytics', label: 'Real-Time\nAnalytics', icon: 'analytics', targetPage: 'analytics' },
    { id: 'tracking', label: 'Multi-Object\nTracking', icon: 'target', targetPage: 'detection', category: 'multi' }
  ],

  detectionCategories: [
    { id: 'humans', title: 'Humans', desc: 'Pedestrians, crowd count & entry zones', icon: 'users' },
    { id: 'vehicles', title: 'Vehicles', desc: 'Cars, bikes, buses, trucks & lanes', icon: 'car' },
    { id: 'animals', title: 'Animals', desc: 'Pets, livestock & wildlife monitoring', icon: 'paw' },
    { id: 'general', title: 'General Objects', desc: 'Bags, tools, parcels & everyday items', icon: 'cube' },
    { id: 'multi', title: 'Multiple Objects', desc: 'Simultaneous multi-class detection', icon: 'layers' },
    { id: 'custom', title: 'Custom Detection', desc: 'User-defined labels for future YOLO model', icon: 'sliders' }
  ],

  cameraSources: [
    { id: 'webcam', title: 'Laptop Webcam', desc: 'Live browser camera via getUserMedia()', icon: 'webcam' },
    { id: 'mobile', title: 'Mobile Camera', desc: 'Rear/front camera on mobile browsers', icon: 'smartphone' },
    { id: 'cctv', title: 'CCTV / IP Camera', desc: 'RTSP / HLS stream configuration UI', icon: 'cctv' },
    { id: 'image', title: 'Upload Image', desc: 'Preview JPG, PNG or WEBP locally', icon: 'image' },
    { id: 'video', title: 'Upload Video', desc: 'Preview MP4 or WEBM locally', icon: 'video' }
  ],

  // Aligned to assets/street-feed.jpg (white sedan, scooter rider, pedestrian)
  demoBoxes: [
    { id: 'car-1', label: 'Car 98.7%', category: 'vehicles', cssClass: '', left: 19.5, top: 48.5, width: 19.5, height: 27.5 },
    { id: 'bike-1', label: 'Bike 96.1%', category: 'vehicles', cssClass: 'is-bike', left: 51.5, top: 46.5, width: 7.2, height: 24 },
    { id: 'person-1', label: 'Person 97.3%', category: 'humans', cssClass: 'is-person', left: 73.5, top: 51.5, width: 6.2, height: 26 }
  ],

  notifications: [
    { id: 1, text: 'Demo prototype loaded — connect Python/YOLO backend for live AI inference.', time: 'Just now', unread: true, level: 'info' },
    { id: 2, text: 'Sample Event: Vehicle count crossed 3,200 in today’s demo summary.', time: '14 min ago', unread: true, level: 'info' },
    { id: 3, text: 'Security Reminder: CCTV RTSP credentials are not configured yet.', time: '1 hr ago', unread: true, level: 'warn' }
  ],

  analyticsSeries: {
    today: {
      labels: ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00'],
      values: [920, 1480, 2110, 1890, 2460, 2050, 1540],
      breakdown: [
        { name: 'People', value: 7398, pct: 59, color: '#00e676' },
        { name: 'Vehicles', value: 3210, pct: 26, color: '#2979ff' },
        { name: 'General', value: 1000, pct: 8, color: '#a855f7' },
        { name: 'Animals', value: 842, pct: 7, color: '#ffb300' }
      ]
    },
    week: {
      labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      values: [10420, 11850, 12940, 12180, 14320, 12110, 10470],
      breakdown: [
        { name: 'People', value: 51480, pct: 61, color: '#00e676' },
        { name: 'Vehicles', value: 21640, pct: 26, color: '#2979ff' },
        { name: 'General', value: 6042, pct: 7, color: '#a855f7' },
        { name: 'Animals', value: 5128, pct: 6, color: '#ffb300' }
      ]
    },
    month: {
      labels: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7'],
      values: [41200, 48900, 52100, 46800, 55400, 51300, 53210],
      breakdown: [
        { name: 'People', value: 216750, pct: 62, color: '#00e676' },
        { name: 'Vehicles', value: 89320, pct: 26, color: '#2979ff' },
        { name: 'General', value: 23400, pct: 6, color: '#a855f7' },
        { name: 'Animals', value: 19440, pct: 6, color: '#ffb300' }
      ]
    }
  },

  recentEvents: [
    { time: '20:41:12', source: 'Demo Street Feed', object: 'Car (Sedan)', conf: '98.7%', status: 'Sample' },
    { time: '20:41:08', source: 'Demo Street Feed', object: 'Person (Pedestrian)', conf: '97.3%', status: 'Sample' },
    { time: '20:40:59', source: 'Demo Street Feed', object: 'Bike (Scooter)', conf: '96.1%', status: 'Sample' },
    { time: '20:38:22', source: 'Gate Cam (Mock)', object: 'Delivery Van', conf: '94.8%', status: 'Sample' },
    { time: '20:35:04', source: 'North Yard (Mock)', object: 'Stray Dog', conf: '92.4%', status: 'Sample' }
  ],

  securityLogs: [
    { time: '20:42:00', event: 'Browser session initialized (local mode)', severity: 'Normal', status: 'Verified' },
    { time: '20:39:15', event: 'Camera permission policy set to explicit prompt', severity: 'Info', status: 'Active' },
    { time: '20:14:40', event: 'RTSP external stream gateway not connected', severity: 'Warning', status: 'Pending' },
    { time: '19:55:11', event: 'Local config storage integrity check passed', severity: 'Normal', status: 'Verified' }
  ],

  searchIndex: [
    { title: 'Dashboard Overview', page: 'dashboard', tag: 'Page' },
    { title: 'Start Live Detection', page: 'detection', tag: 'Action' },
    { title: 'Laptop Webcam Source', page: 'detection', source: 'webcam', tag: 'Camera' },
    { title: 'Mobile Camera Source', page: 'detection', source: 'mobile', tag: 'Camera' },
    { title: 'CCTV / IP Camera Config', page: 'detection', source: 'cctv', tag: 'Camera' },
    { title: 'Upload Image Preview', page: 'detection', source: 'image', tag: 'Upload' },
    { title: 'Upload Video Preview', page: 'detection', source: 'video', tag: 'Upload' },
    { title: 'Vehicle Recognition', page: 'detection', category: 'vehicles', tag: 'Category' },
    { title: 'Animal Detection', page: 'detection', category: 'animals', tag: 'Category' },
    { title: 'Human Detection', page: 'detection', category: 'humans', tag: 'Category' },
    { title: 'Analytics & Reports', page: 'analytics', tag: 'Page' },
    { title: 'Security & Access Logs', page: 'security', tag: 'Page' },
    { title: 'Settings & Thresholds', page: 'settings', tag: 'Page' },
    { title: 'About HANJEC BIZON', page: 'about', tag: 'Page' }
  ]
};
