<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';

$shopId = (int)$config['app']['shop_id'];
$stmt = $pdo->prepare('SELECT name FROM pf_shops WHERE id = ? AND status = "active"');
$stmt->execute([$shopId]);
$shop = $stmt->fetch();
if (!$shop) {
    http_response_code(500);
    exit('Shop configuration not found. Check pf_shops and shop_id.');
}
?>
<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>অনলাইন প্রিন্ট অর্ডার - <?= h($shop['name']) ?></title>
<style>
*{box-sizing:border-box}body{font-family:system-ui,"Noto Sans Bengali",sans-serif;background:#f4f6f8;margin:0;color:#17202a}
main{max-width:680px;margin:35px auto;padding:22px}.panel{background:#fff;border:1px solid #e4e8ec;border-radius:14px;padding:24px;box-shadow:0 8px 28px #17202a0b}
h1{font-size:25px;margin-top:0}.muted{color:#64748b;font-size:14px}label{display:block;font-weight:600;margin:16px 0 7px}
input,select,button{width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:8px;font:inherit}
button{background:#146c43;color:#fff;border:0;font-weight:700;margin-top:20px;cursor:pointer}
.note{background:#eff6ff;padding:12px;border-radius:8px;font-size:14px}
</style>
</head>
<body>
<main><section class="panel">
<h1><?= h($shop['name']) ?> — অনলাইন প্রিন্ট অর্ডার</h1>
<p class="muted">PDF, Word, Excel অথবা ছবি আপলোড করে প্রিন্ট অর্ডার দিন।</p>
<p class="note">ফাইল সর্বোচ্চ <?= (int)($config['app']['max_upload_bytes']/1024/1024) ?> MB। অর্ডার জমা হলে দোকান থেকে মূল্য ও পেমেন্ট নিশ্চিত করা হবে।</p>
<?php if (!empty($_SESSION['pf_flash'])): ?>
<p class="note"><?= h($_SESSION['pf_flash']) ?></p>
<?php unset($_SESSION['pf_flash']); endif; ?>
<form action="upload.php" method="post" enctype="multipart/form-data">
<input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
<label for="customer_name">আপনার নাম</label>
<input id="customer_name" name="customer_name" maxlength="120" required>
<label for="phone">মোবাইল নম্বর</label>
<input id="phone" name="phone" maxlength="30" required>
<label for="file">প্রিন্টের ফাইল</label>
<input id="file" type="file" name="document" accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png" required>
<label for="copies">কপি সংখ্যা</label>
<input id="copies" type="number" name="copies" min="1" max="100" value="1" required>
<label for="color_mode">প্রিন্টের ধরন</label>
<select id="color_mode" name="color_mode"><option value="bw">সাদা-কালো</option><option value="color">কালার</option></select>
<label for="paper_size">কাগজের সাইজ</label>
<select id="paper_size" name="paper_size"><option>A4</option><option>LEGAL</option><option>A3</option></select>
<label for="sides">প্রিন্ট</label>
<select id="sides" name="sides"><option value="single">একপাশে</option><option value="duplex">দুইপাশে</option></select>
<button type="submit">অর্ডার জমা দিন</button>
</form>
<p class="muted">এটি প্রাথমিক অর্ডার গ্রহণ ব্যবস্থা। পেমেন্ট ও অটোমেটিক প্রিন্টিং পরবর্তী ধাপে যুক্ত হবে।</p>
</section></main>
</body></html>
