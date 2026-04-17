# Multi-Repository Testing Guide

## 🎉 Setup Complete!

You now have **two repositories** configured:

### 1. **KYC (ID Verification)** - Default
- **Path**: `ID-Verification-OpenKYC/graphify-out/graph.json`
- **GitLab**: https://gitlab.com/234santhosh234/id-verification-openkyc
- **Graph**: 4,837 nodes, 62,677 edges
- **Communities**: 23 architectural clusters
- **Description**: Identity verification system with document validation and biometric checks

### 2. **OCR (EasyOCR)** - New!
- **Path**: `EasyOCR/graphify-out/graph.json`
- **GitLab**: https://gitlab.com/234santhosh234/easyocr
- **Graph**: 15 nodes, 18 edges
- **Communities**: 4 (Core API, Text Detection, Text Recognition, Image Processing)
- **Description**: Ready-to-use OCR with 80+ languages support

---

## 🧪 Test Scenarios

### Test 1: Check Current Repository

```
In Slack, type:
/use
```

**Expected Output:**
```
📚 Current Repository: KYC (ID Verification)

Available Repositories:
• /use kyc - KYC (ID Verification)
  Identity verification system with document validation and biometric checks
  Aliases: kyc, id-verification, verification, idkit

• /use ocr - OCR (EasyOCR - Text Recognition)
  Ready-to-use OCR with 80+ languages support. Python-based text detection and recognition library.
  Aliases: ocr, easyocr, text-recognition, document-ocr, text-extraction
```

---

### Test 2: Switch to OCR Repository

```
/use ocr
```

**Expected Output:**
```
✅ Switched to OCR (EasyOCR - Text Recognition)

Ready-to-use OCR with 80+ languages support. Python-based text detection and recognition library.

You can now ask questions about this codebase!
```

---

### Test 3: Ask Question About OCR (in a thread)

```
@bot What is the Reader component?
```

**Expected Response** (creates thread):
```
The **Reader** component is the main entry point for EasyOCR. It:

Located in: `easyocr/easyocr.py`

**Connections:**
- Uses Detection for finding text regions
- Uses Recognition for reading detected text
- Uses Image Processing for preprocessing
- Loads Configuration for language settings

It orchestrates the entire OCR pipeline: detection → preprocessing → recognition.
```

**Then in the thread (NO @mention needed):**
```
How does detection work?
```

**Expected Response** (remembers context):
```
Detection in EasyOCR has two implementations:

1. **CRAFT (Text Detector)** - Character Region Awareness for Text detection
2. **DBNet (Text Detector)** - Differentiable Binarization Network

Both are invoked by the Detection module (`easyocr/detection.py`). They use:
- Image Processing for preprocessing
- CRAFT uses traditional computer vision techniques
- DBNet uses ResNet or MobileNetV3 backbones for neural detection

The Detection module chooses which detector to use based on configuration.
```

---

### Test 4: Switch Back to KYC

```
/use kyc
```

**Expected Output:**
```
✅ Switched to KYC (ID Verification)

Identity verification system with document validation and biometric checks

You can now ask questions about this codebase!
```

---

### Test 5: Ask Question About KYC (new thread)

```
@bot What is the verification system?
```

**Expected Response** (different context now):
```
The verification system validates IDs through:
1. **Biometric Verification System** - Detects spoofing attempts
2. **Document Integrity Checks** - Three-layer validation
3. **Face Comparison Section** - Same-person matching

These components are orchestrated by VerificationService...
[etc - answers about KYC, not OCR]
```

---

## 🔍 What to Verify

### ✅ Repository Switching
- [ ] `/use` shows current repo and list
- [ ] `/use ocr` switches to OCR context
- [ ] `/use kyc` switches back to KYC context
- [ ] Subsequent questions use the correct graph

### ✅ Thread-Based Conversations
- [ ] Bot creates threads for @mentions
- [ ] Follow-up questions in thread don't need @mention
- [ ] Bot remembers context within threads
- [ ] Different threads have isolated contexts

### ✅ Context Isolation
- [ ] Questions about OCR get OCR-specific answers
- [ ] Questions about KYC get KYC-specific answers
- [ ] Switching repos changes the knowledge base used

---

## 📊 Architecture Comparison

| Feature | KYC Repository | OCR Repository |
|---------|---------------|----------------|
| Graph Size | 4,837 nodes | 15 nodes |
| Communities | 23 clusters | 4 clusters |
| Focus | Identity verification | Text recognition |
| Main Components | VerificationService, BiometricSystem, DocumentChecks | Reader, Detection, Recognition |
| Technologies | Firebase, Face matching, Document scanning | CRAFT, DBNet, Image processing |

---

## 🐛 Troubleshooting

### Issue: `/use ocr` says "Graph not found"

**Check:**
```bash
ls -la EasyOCR/graphify-out/graph.json
```

Should show the file exists.

**Fix:** Restart bot
```bash
pkill -f "node index.js"
cd slack-kb-bot
npm start
```

---

### Issue: Bot doesn't remember context in threads

**Check logs:**
```bash
tail -f slack-kb-bot/bot.log
```

Look for:
```
✨ New conversation thread started: C0123-1234.567
🧵 Thread reply from U0123: How does it work?
💬 Thread reply in thread: C0123-1234.567 (2 exchanges)
```

---

### Issue: Bot responds about wrong repository

**Verify active repo:**
```
/use
```

Then switch to correct one:
```
/use kyc    # or /use ocr
```

---

## 🎓 Testing /onboard Command

### Test 1: Onboard for OCR

```
1. Switch to OCR: /use ocr
2. Generate guide: /onboard text detection
```

**Expected:**
```
🎓 Onboarding Guide: text detection

## Overview
Text detection in EasyOCR locates text regions in images before recognition.

## Start Here
1. Read Detection (`easyocr/detection.py`) - Entry point
2. Understand CRAFT (`easyocr/craft.py`) - Traditional detector
3. Study DBNet (`easyocr/DBNet/DBNet.py`) - Neural detector

## Key Concepts
- Two detection approaches: CRAFT and DBNet
- CRAFT: Character-level detection
- DBNet: Differentiable binarization
- Both output text region coordinates

## Common Tasks
- Add new detector: Extend Detection module
- Tune detection threshold: Modify detector config
- Debug detection: Check imgproc preprocessing
```

### Test 2: Onboard for KYC

```
1. Switch to KYC: /use kyc
2. Generate guide: /onboard authentication
```

**Expected:** Guide specific to KYC's auth system (different from OCR)

---

## 🚀 Next Steps

### 1. Add More Repositories

Edit `slack-kb-bot/repositories.json`:

```json
{
  "repositories": {
    "kyc": { ... },
    "ocr": { ... },
    "payment": {
      "name": "Payment-Processing",
      "displayName": "Payment (Transaction System)",
      "graphPath": "../Payment-Processing/graphify-out/graph.json",
      "description": "Payment gateway integration",
      "aliases": ["payment", "transactions", "billing"]
    }
  }
}
```

### 2. Set Up Webhooks

For auto-updates on git push:

**GitLab → Settings → Webhooks**
- URL: `http://YOUR_SERVER:3001/webhook/gitlab`
- Secret: (from `.env`)
- Trigger: Push events

### 3. Test Parallel Conversations

Open multiple threads:
- Thread A: Ask about KYC authentication
- Thread B: Switch to OCR, ask about detection
- Thread C: Back to KYC, ask about database

All should maintain separate contexts!

---

## ✅ Success Criteria

- [ ] `/use` command works
- [ ] `/use ocr` loads OCR graph
- [ ] `/use kyc` loads KYC graph
- [ ] Questions get answers from correct repository
- [ ] Thread replies don't need @mention
- [ ] Context is remembered within threads
- [ ] Different threads are isolated
- [ ] `/onboard` generates appropriate guides

---

## 📝 Summary

You now have a **multi-repository knowledge base bot** that can:

1. ✅ Switch between codebases on-the-fly
2. ✅ Maintain thread-based conversation contexts
3. ✅ Answer questions from the correct knowledge graph
4. ✅ Generate onboarding guides per repository
5. ✅ Support parallel conversations
6. ✅ Auto-update from git webhooks (when deployed)

**Ready for production testing!** 🎉
