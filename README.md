<div align="center">

# ☁️ n8n-nodes-aws-s3-custom

**An [n8n](https://n8n.io/) community node for AWS S3 and S3-compatible storage**
Upload · Download · Copy · Move · Delete — with credentials you can pass in at runtime.

[![npm version](https://img.shields.io/npm/v/@cdmx/n8n-nodes-aws-s3-custom?color=cb3837&logo=npm&logoColor=white)](https://www.npmjs.com/package/@cdmx/n8n-nodes-aws-s3-custom)
[![npm downloads](https://img.shields.io/npm/dm/@cdmx/n8n-nodes-aws-s3-custom?color=2ea44f&logo=npm&logoColor=white)](https://www.npmjs.com/package/@cdmx/n8n-nodes-aws-s3-custom)
[![build](https://img.shields.io/github/actions/workflow/status/cdmx-in/n8n-nodes-aws-s3-custom/npm-publish.yml?branch=master&label=build&logo=githubactions&logoColor=white)](https://github.com/cdmx-in/n8n-nodes-aws-s3-custom/actions/workflows/npm-publish.yml)
[![license](https://img.shields.io/github/license/cdmx-in/n8n-nodes-aws-s3-custom?color=blue)](LICENSE.md)
<br>
![n8n community node](https://img.shields.io/badge/n8n-community%20node-ff6d5a?logo=n8n&logoColor=white)
![AWS SDK v3](https://img.shields.io/badge/AWS%20SDK-v3-ff9900?logo=amazonaws&logoColor=white)
![S3 compatible](https://img.shields.io/badge/S3-compatible%20endpoints-3b82f6)
![Node 20+](https://img.shields.io/badge/node-%E2%89%A520-339933?logo=nodedotjs&logoColor=white)

[📦 Install](#-installation) · [✨ Why](#-why-this-node) · [🔧 Operations](#-operations) · [🔌 Connection](#-connection-settings) · [🧪 Compatibility](#-compatibility) · [🔨 Development](#-development)

</div>

---

## ✨ Why this node

| | |
|---|---|
| 🧰 **SDK** | Built on the **AWS SDK for JavaScript v3** (modular and actively maintained) |
| 🔑 **Credentials** | Plain node parameters, not the n8n credential store. Use expressions to pull keys from a previous node or an external secret store, and rotate them freely |
| 🌍 **Targets** | AWS S3 **and S3-compatible services** through a custom endpoint |

> [!TIP]
> Because the keys are ordinary parameters, you can set **Access Key ID** and **Secret Access Key** with expressions (for example `{{ $('Get secrets').item.json.accessKey }}`) instead of typing them into the node.

---

## 📦 Installation

**In n8n (self-hosted):** go to **Settings → Community Nodes → Install**, enter

```
@cdmx/n8n-nodes-aws-s3-custom
```

accept the community-node risk prompt, and install. See the n8n [community nodes guide](https://docs.n8n.io/integrations/community-nodes/installation/) for details.

**Manually (Docker / custom images):**

```bash
cd ~/.n8n/nodes
npm install @cdmx/n8n-nodes-aws-s3-custom
```

Then restart n8n.

> [!NOTE]
> This is an unverified community node, so it is available on self-hosted n8n. Community-node installs must be enabled on your instance (`N8N_COMMUNITY_PACKAGES_ENABLED` is on by default).

---

## 🔧 Operations

All operations work on the **File** resource.

| Operation | Icon | What it does | Main inputs |
|---|:---:|---|---|
| **Upload** | ⬆️ | Upload binary data or text as an object (multipart upload). Binary uploads keep the file's mime type as the object `Content-Type`; optional **Tags** are applied to the object | Bucket Name, File Name, Binary data toggle, *Input Binary Field* (default `data`) or *File Content*, optional Tags |
| **Download** | ⬇️ | Download an object into a binary field | Bucket Name, File Key, *Put Output File in Field* (default `data`) |
| **Copy** | 📄 | Copy an object, within a bucket or across buckets | Source Path, Destination Path (`/bucket/key`) |
| **Move** | ✂️ | Copy then delete the source | Source Path, Destination Path (`/bucket/key`) |
| **Delete** | 🗑️ | Delete an object | Bucket Name, File Key, optional *Version ID* |

```text
Source Path:       /my-bucket/reports/2026/jan.csv
Destination Path:  /archive-bucket/reports/2026/jan.csv
```

---

## 🔌 Connection settings

Every node has these fields at the top:

| Field | Required | Notes |
|---|:---:|---|
| **Provider** | – | `aws` (default), or `custom` to use an S3-compatible service |
| **Region** | ✅ | Pick the region from the list (for S3-compatible services, use the region your provider expects, often `us-east-1`) |
| **Access Key ID** | ✅ | |
| **Secret Access Key** | ✅ | Masked in the editor |
| **Custom Endpoint** | for `custom` | Full URL, for example `https://s3.example.com`. Used only when **Provider** is `custom`; requests then use path-style addressing |

### 🪣 S3-compatible storage

Set **Provider** to `custom`, fill in **Custom Endpoint**, and use the access keys of that service.

> [!IMPORTANT]
> If **Provider** is `custom` but **Custom Endpoint** is empty, the node falls back to AWS.

---

## 🧪 Compatibility

| Component | Status |
|---|---|
| n8n **2.50.11** (latest at the time of writing) | ✅ Loads and runs all five operations |
| n8n **2.30.7** | ✅ Loads and runs all five operations |
| n8n Nodes API | ✅ Declares API version **1** (n8n 2.x accepts up to 1) |
| Node.js | ✅ 20 or newer (required by AWS SDK v3) |

Last checked on **2026-12-15**: the published package was installed into a clean n8n and a workflow (upload text → download → upload binary → copy → move → delete) was executed against an S3-compatible server.

---

## ⚠️ Good to know

> [!WARNING]
> **Keys typed straight into the node are saved in the workflow JSON.** Prefer expressions that read from a secret store, and avoid sharing or exporting such workflows.

- 🔁 **Connection settings are read once per run**, from the first input item. All items use the same region, keys and endpoint.
- 📥 **Downloads are held in memory** before being written to the binary field, so very large files need matching memory.

---

## 🔨 Development

```bash
npm ci
npm run build    # compile TypeScript and copy the icon
npm test         # jest unit tests (AWS SDK is mocked)
npm run lint
```

The tests include a **package contract** check: it fails if the shipped source imports a package that is not declared as a runtime dependency (the bug behind 0.1.7).

### 🚀 Releasing

Releases are published to npm by GitHub Actions when `package.json` changes on `master` (or a GitHub release is created). The pipeline builds and runs the tests first, and checks that the `NPM_TOKEN` repository secret is present and accepted before publishing.

1. Bump `version` in `package.json` and open a pull request (CI runs build and tests).
2. Merge it. The publish job runs automatically.

---

## 📝 Version history

| Version | Notes |
|---|---|
| **0.1.9** | 🐛 Fixes: Upload **Tags** are now applied to the object; binary uploads keep their **Content-Type**; Copy no longer makes n8n fail to load a workflow that stores an empty `additionalFields`; folder helper key and result typo. ✅ Added node-level tests for upload and a node-definition check. |
| 0.1.8 | 🐛 Fix: declare `@aws-sdk/client-s3` and `change-case` as runtime dependencies. 0.1.7 failed to load when installed by n8n. ✅ Added tests, CI build and test gate, token check. |
| 0.1.x | Custom endpoint and provider support, download and publish fixes. See the [commit history](https://github.com/cdmx-in/n8n-nodes-aws-s3-custom/commits/master). |

---

## 🔗 Resources

- 📚 [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- 🧰 [AWS SDK for JavaScript v3 — S3 client](https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/latest/client/s3/)
- 🐞 [Report an issue](https://github.com/cdmx-in/n8n-nodes-aws-s3-custom/issues)

## 📄 License

[MIT](LICENSE.md)
