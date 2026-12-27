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

$maxBytes = (int)($config['app']['max_upload_bytes'] ?? (20 * 1024 * 1024));
$maxMb = max(1, (int)round($maxBytes / 1024 / 1024));
$maxFiles = 20;

$flashMsg = (string)($_SESSION['pf_flash'] ?? '');
$flashType = (string)($_SESSION['pf_flash_type'] ?? 'info');
$lastOrder = is_array($_SESSION['pf_last_order'] ?? null) ? $_SESSION['pf_last_order'] : null;
unset($_SESSION['pf_flash'], $_SESSION['pf_flash_type'], $_SESSION['pf_last_order']);
?>
<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>অনলাইন প্রিন্ট অর্ডার - <?= h($shop['name']) ?></title>
<style>
*{box-sizing:border-box}
body{font-family:system-ui,"Noto Sans Bengali",sans-serif;background:#f4f6f8;margin:0;color:#17202a}
main{max-width:680px;margin:35px auto;padding:22px}
.panel{background:#fff;border:1px solid #e4e8ec;border-radius:14px;padding:24px;box-shadow:0 8px 28px #17202a0b}
h1{font-size:25px;margin-top:0;margin-bottom:8px}
.muted{color:#64748b;font-size:14px;line-height:1.5}
label{display:block;font-weight:600;margin:16px 0 7px}
input,select,button{width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:8px;font:inherit;background:#fff}
input[type="file"]{padding:10px;background:#f8fafc;cursor:pointer}
input[type="file"]:hover{border-color:#146c43;background:#f0fdf4}
button[type="submit"]{background:#146c43;color:#fff;border:0;font-weight:700;margin-top:20px;cursor:pointer;transition:background .15s}
button[type="submit"]:hover{background:#0f5132}
button[type="submit"]:disabled{opacity:.65;cursor:not-allowed}
.note{background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a;padding:12px;border-radius:8px;font-size:14px;margin:12px 0}
.note-error{background:#fef2f2;border:1px solid #fecaca;color:#991b1b}
.note-success{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46}
.pay-cta-box{background:#ecfdf5;border:1px solid #6ee7b7;color:#065f46;padding:16px;border-radius:10px;margin:14px 0}
.pay-cta-box p{margin:0 0 10px;font-size:14px;line-height:1.5}
.pay-cta-btn{display:inline-block;background:#146c43;color:#fff;text-decoration:none;font-weight:700;padding:10px 16px;border-radius:8px;font-size:14px}
.pay-cta-btn:hover{background:#0f5132}
.file-hint{margin:6px 0 0;font-size:12px;color:#64748b}
.file-list-wrap{margin-top:10px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;overflow:hidden;display:none}
.file-list-head{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;background:#f1f5f9;border-bottom:1px solid #e2e8f0;font-size:12px;font-weight:600;color:#334155}
.clear-btn{width:auto;padding:2px 8px;margin:0;border:1px solid #fca5a5;border-radius:6px;background:#fef2f2;color:#b91c1c;font-size:11px;font-weight:600;cursor:pointer}
.clear-btn:hover{background:#fee2e2}
.file-list{list-style:none;margin:0;padding:0;max-height:240px;overflow-y:auto}
.file-item{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:13px}
.file-item:last-child{border-bottom:0}
.file-item.is-invalid{background:#fef2f2;color:#991b1b}
.file-meta{min-width:0;flex:1}
.file-name{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.file-size{font-size:11px;color:#64748b;margin-top:2px}
.file-item.is-invalid .file-size{color:#b91c1c}
.remove-btn{width:auto;min-width:28px;height:28px;padding:0 8px;margin:0;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#475569;font-size:14px;line-height:1;cursor:pointer;flex-shrink:0}
.remove-btn:hover{background:#fee2e2;border-color:#fca5a5;color:#b91c1c}
.file-error-box{margin-top:8px;padding:8px 12px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:13px;display:none}
</style>
</head>
<body>
<main><section class="panel">
<h1><?= h($shop['name']) ?> — অনলাইন প্রিন্ট অর্ডার</h1>
<p class="muted">PDF, Word, Excel অথবা ছবি আপলোড করে প্রিন্ট অর্ডার দিন।</p>
<p class="note">প্রতিটি ফাইল সর্বোচ্চ <?= $maxMb ?> MB (এক অর্ডারে সর্বোচ্চ <?= $maxFiles ?>টি ফাইল)। অর্ডার জমা হলে দোকান থেকে মূল্য ও পেমেন্ট নিশ্চিত করা হবে।</p>

<?php if ($lastOrder && !empty($lastOrder['order_number'])):
  $lastOrderNo = (string)$lastOrder['order_number'];
  $lastFileCount = (int)($lastOrder['file_count'] ?? 1);
?>
<div class="pay-cta-box">
  <p>
    <strong>অর্ডার সফলভাবে জমা হয়েছে!</strong><br>
    অর্ডার নম্বর: <code><?= h($lastOrderNo) ?></code>
    <?php if ($lastFileCount > 1): ?> · মোট <?= $lastFileCount ?>টি ফাইল<?php endif; ?><br>
    দোকান থেকে মূল্য জানানোর পর নিচের বাটনে চাপ দিয়ে বিকাশ/নগদ TrxID জমা দিন।
  </p>
  <a class="pay-cta-btn" href="pay.php?order=<?= urlencode($lastOrderNo) ?>">পেমেন্ট জমা দিন (<?= h($lastOrderNo) ?>) →</a>
</div>
<?php elseif ($flashMsg !== ''): ?>
<p class="note <?= $flashType === 'error' ? 'note-error' : 'note-success' ?>"><?= h($flashMsg) ?></p>
<?php endif; ?>

<form id="printOrderForm" action="upload.php" method="post" enctype="multipart/form-data">
  <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">

  <label for="customer_name">আপনার নাম</label>
  <input id="customer_name" name="customer_name" maxlength="120" required>

  <label for="phone">মোবাইল নম্বর</label>
  <input id="phone" name="phone" maxlength="30" required>

  <label for="file">প্রিন্টের ফাইল (একাধিক ফাইল দেওয়া যাবে)</label>
  <input id="file" type="file" name="documents[]" accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png" multiple required>
  <p class="file-hint">একসাথে একাধিক ফাইল সিলেক্ট করুন, অথবা বারবার "Choose File" চেপে আরও ফাইল যোগ করুন।</p>

  <div id="fileErrorBox" class="file-error-box" role="alert"></div>

  <div id="fileListWrap" class="file-list-wrap">
    <div class="file-list-head">
      <span id="fileSummary">নির্বাচিত ফাইল: 0টি</span>
      <button type="button" id="clearFilesBtn" class="clear-btn">সব মুছুন</button>
    </div>
    <ul id="fileList" class="file-list"></ul>
  </div>

  <label for="copies">কপি সংখ্যা (প্রতিটি ফাইল)</label>
  <input id="copies" type="number" name="copies" min="1" max="100" value="1" required>

  <label for="color_mode">প্রিন্টের ধরন</label>
  <select id="color_mode" name="color_mode">
    <option value="bw">সাদা-কালো</option>
    <option value="color">কালার</option>
  </select>

  <label for="paper_size">কাগজের সাইজ</label>
  <select id="paper_size" name="paper_size">
    <option>A4</option>
    <option>LEGAL</option>
    <option>A3</option>
  </select>

  <label for="sides">প্রিন্ট</label>
  <select id="sides" name="sides">
    <option value="single">একপাশে</option>
    <option value="duplex">দুইপাশে</option>
  </select>

  <button id="submitBtn" type="submit">অর্ডার জমা দিন</button>
</form>

<p class="muted" style="margin-top:16px">একই অর্ডারে একাধিক ফাইল পাঠালে সবগুলো ফাইল একটি অর্ডার নম্বরেই দোকানে পৌঁছে যাবে।</p>
</section></main>

<script>
(function () {
  var MAX_BYTES = <?= $maxBytes ?>;
  var MAX_MB = <?= $maxMb ?>;
  var MAX_FILES = <?= $maxFiles ?>;
  var ALLOWED_EXT = { pdf: 1, doc: 1, docx: 1, xls: 1, xlsx: 1, jpg: 1, jpeg: 1, png: 1 };

  var form = document.getElementById('printOrderForm');
  var fileInput = document.getElementById('file');
  var listWrap = document.getElementById('fileListWrap');
  var listEl = document.getElementById('fileList');
  var summaryEl = document.getElementById('fileSummary');
  var clearBtn = document.getElementById('clearFilesBtn');
  var errorBox = document.getElementById('fileErrorBox');
  var submitBtn = document.getElementById('submitBtn');

  var canAccumulate = typeof DataTransfer !== 'undefined';
  var selectedFiles = [];

  function formatBytes(bytes) {
    if (bytes <= 0) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function getExt(name) {
    var dot = name.lastIndexOf('.');
    return dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
  }

  function getFileError(file) {
    var ext = getExt(file.name);
    if (!ALLOWED_EXT[ext]) return 'এই ফরম্যাট গ্রহণযোগ্য নয় (PDF, Word, Excel, JPG, PNG দিন)';
    if (file.size <= 0) return 'ফাইলটি খালি';
    if (file.size > MAX_BYTES) return 'ফাইল ' + MAX_MB + ' MB সীমা অতিক্রম করেছে';
    return '';
  }

  function showError(msg) {
    if (!msg) {
      errorBox.style.display = 'none';
      errorBox.textContent = '';
      return;
    }
    errorBox.textContent = msg;
    errorBox.style.display = 'block';
  }

  function syncInputFiles() {
    if (!canAccumulate) return;
    var dt = new DataTransfer();
    for (var i = 0; i < selectedFiles.length; i++) {
      dt.items.add(selectedFiles[i]);
    }
    fileInput.files = dt.files;
  }

  function renderFiles() {
    listEl.innerHTML = '';
    if (selectedFiles.length === 0) {
      listWrap.style.display = 'none';
      return;
    }

    var totalBytes = 0;
    var hasInvalid = false;

    for (var i = 0; i < selectedFiles.length; i++) {
      (function (idx) {
        var file = selectedFiles[idx];
        var err = getFileError(file);
        if (err) hasInvalid = true;
        totalBytes += file.size;

        var li = document.createElement('li');
        li.className = 'file-item' + (err ? ' is-invalid' : '');

        var meta = document.createElement('div');
        meta.className = 'file-meta';

        var nameDiv = document.createElement('div');
        nameDiv.className = 'file-name';
        nameDiv.textContent = (idx + 1) + '. ' + file.name;

        var sizeDiv = document.createElement('div');
        sizeDiv.className = 'file-size';
        sizeDiv.textContent = formatBytes(file.size) + (err ? ' — ' + err : '');

        meta.appendChild(nameDiv);
        meta.appendChild(sizeDiv);
        li.appendChild(meta);

        if (canAccumulate) {
          var removeBtn = document.createElement('button');
          removeBtn.type = 'button';
          removeBtn.className = 'remove-btn';
          removeBtn.title = 'ফাইল বাদ দিন';
          removeBtn.textContent = '×';
          removeBtn.addEventListener('click', function () {
            selectedFiles.splice(idx, 1);
            syncInputFiles();
            showError('');
            renderFiles();
          });
          li.appendChild(removeBtn);
        }

        listEl.appendChild(li);
      })(i);
    }

    summaryEl.textContent = 'মোট ' + selectedFiles.length + 'টি ফাইল নির্বাচিত (' + formatBytes(totalBytes) + ')';
    listWrap.style.display = 'block';
    clearBtn.style.display = canAccumulate ? 'inline-block' : 'none';

    if (hasInvalid) {
      showError('লাল রঙের ফাইলটি বাদ দিন অথবা সঠিক ফাইল সিলেক্ট করুন।');
    }
  }

  fileInput.addEventListener('change', function () {
    showError('');
    var incoming = Array.prototype.slice.call(fileInput.files || []);
    if (!canAccumulate) {
      selectedFiles = incoming;
      if (selectedFiles.length > MAX_FILES) {
        showError('এক অর্ডারে সর্বোচ্চ ' + MAX_FILES + 'টি ফাইল পাঠানো যাবে।');
      }
      renderFiles();
      return;
    }

    var skippedLimit = false;
    for (var i = 0; i < incoming.length; i++) {
      var f = incoming[i];
      var isDup = selectedFiles.some(function (ex) {
        return ex.name === f.name && ex.size === f.size && ex.lastModified === f.lastModified;
      });
      if (isDup) continue;
      if (selectedFiles.length >= MAX_FILES) {
        skippedLimit = true;
        break;
      }
      selectedFiles.push(f);
    }

    syncInputFiles();
    renderFiles();
    if (skippedLimit) {
      showError('এক অর্ডারে সর্বোচ্চ ' + MAX_FILES + 'টি ফাইল যোগ করা যাবে।');
    }
  });

  clearBtn.addEventListener('click', function () {
    selectedFiles = [];
    syncInputFiles();
    showError('');
    renderFiles();
  });

  form.addEventListener('submit', function (e) {
    if (selectedFiles.length === 0 && (!fileInput.files || fileInput.files.length === 0)) {
      e.preventDefault();
      showError('অন্তত ১টি ফাইল সিলেক্ট করুন।');
      return;
    }

    var filesToCheck = selectedFiles.length > 0 ? selectedFiles : Array.prototype.slice.call(fileInput.files || []);
    if (filesToCheck.length > MAX_FILES) {
      e.preventDefault();
      showError('এক অর্ডারে সর্বোচ্চ ' + MAX_FILES + 'টি ফাইল পাঠানো যাবে।');
      return;
    }

    for (var i = 0; i < filesToCheck.length; i++) {
      var err = getFileError(filesToCheck[i]);
      if (err) {
        e.preventDefault();
        showError('"' + filesToCheck[i].name + '": ' + err);
        return;
      }
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'ফাইল আপলোড হচ্ছে, অপেক্ষা করুন...';
  });
})();
</script>
</body>
</html>
