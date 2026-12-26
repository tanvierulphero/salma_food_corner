PRINTFLOW - CPANEL INTEGRATION STARTER
=====================================

এটি আপনার বিদ্যমান localmarket247.top ওয়েবসাইটে /print মডিউল হিসেবে যুক্ত করার
একটি নিরাপদ প্রাথমিক কাঠামো। এটি আপনার পুরোনো ওয়েবসাইটের ফাইল overwrite করে না।

গুরুত্বপূর্ণ:
- প্রথমে সম্পূর্ণ cPanel backup নিন।
- public_html-এর বাইরে private_storage রাখুন।
- config.php-তে database credentials দিন।
- SQL import করার আগে টেবিলের নাম দেখে নিন। সব টেবিল pf_ prefix ব্যবহার করে।
- এই starter-এ অনলাইন payment gateway ও automatic printer agent এখনো সক্রিয় নয়।
- Word/Excel ফাইল আপলোড সংরক্ষণ হয়; প্রিন্টের আগে LibreOffice-ভিত্তিক conversion agent
  আলাদাভাবে তৈরি/ইনস্টল করতে হবে।
- বিদ্যমান admin login reuse করতে আপনার বর্তমান login/session code দেখতে হবে।
  অনুমান করে নতুন admin authentication বসানো হয়নি।

INSTALL:
1) cPanel > File Manager > public_html-এ print নামে folder তৈরি করুন।
2) public_print folder-এর ভেতরের সব ফাইল public_html/print/ এ upload করুন।
3) public_html-এর এক ধাপ উপরে printflow_storage নামে folder তৈরি করুন।
   উদাহরণ: /home/CPANELUSER/printflow_storage/
   folder permission সাধারণত 0750 বা hosting-এর নির্দেশনা অনুযায়ী দিন।
4) sql/printflow_cpanel.sql phpMyAdmin দিয়ে import করুন।
5) print/config.example.php কপি করে config.php বানান।
6) DB_HOST, DB_NAME, DB_USER, DB_PASS, STORAGE_PATH, BASE_URL ঠিক করুন।
7) PHP 8.1+, PDO MySQL, Fileinfo extension চালু রাখুন।
8) https://localmarket247.top/print/ খুলে পরীক্ষা করুন।

যদি আপনার public_html-এর path আলাদা হয়, cPanel File Manager-এ public_html-এর
এক ধাপ উপরের path দেখে STORAGE_PATH সেট করুন।

UPLOAD LIMIT:
cPanel MultiPHP INI Editor-এ upload_max_filesize ও post_max_size অন্তত 25M দিন।
সার্ভার সীমা বেশি হলেও অ্যাপের নিজস্ব সীমা 20MB।

NEXT:
- বর্তমান সাইটের login/session include করে admin route protect করা।
- দোকানের প্রকৃত rate অনুযায়ী price rules।
- PDF page count ও Office-to-PDF conversion।
- Payment gateway server-side verification।
- Windows Print Agent এবং print queue।
