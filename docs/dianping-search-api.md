# 大众点评搜索 HTTP API

此接口是独立的 HTTP JSON API，不依赖 MCP。服务端通过 SearchApi.io 百度搜索（配置 `SEARCHAPI_API_KEY` 时）或 SearXNG 获取结果，并只返回大众点评商户页面。

## 请求

```http
GET /api/plugins/dianping-search?city=呼和浩特&keyword=烧麦&limit=5
Authorization: Bearer <DIANPING_SEARCH_API_TOKEN>
```

生产环境：

```text
https://www.emomc.cn/api/plugins/dianping-search?city=%E5%91%BC%E5%92%8C%E6%B5%A9%E7%89%B9&keyword=%E7%83%A7%E9%BA%A6&limit=5
```

请求参数：

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `keyword` | 是 | 商户或美食关键词，1-80 个字符 |
| `city` | 否 | 城市，1-80 个字符；默认 `呼和浩特` |
| `limit` | 否 | 返回条数，1-10；默认 `5` |

鉴权使用 HTTP `Authorization` 请求头。服务器需设置至少 32 个字符的 `DIANPING_SEARCH_API_TOKEN`。不要把令牌放在 URL、浏览器代码或公开仓库中。

## 示例

```bash
curl --get 'https://www.emomc.cn/api/plugins/dianping-search' \
  --data-urlencode 'city=呼和浩特' \
  --data-urlencode 'keyword=烧麦' \
  --data-urlencode 'limit=5' \
  --header 'Authorization: Bearer YOUR_DIANPING_SEARCH_API_TOKEN'
```

成功响应：

```json
{
  "online": true,
  "searchSucceeded": true,
  "provider": "SearchApi.io (Baidu)",
  "city": "呼和浩特",
  "keyword": "烧麦",
  "query": "site:dianping.com/shop/ 呼和浩特 烧麦 大众点评",
  "searchedAt": "2026-11-07T12:00:00.000Z",
  "resultCount": 1,
  "results": [
    {
      "title": "商户名称",
      "url": "https://www.dianping.com/shop/123456",
      "snippet": "搜索引擎返回的摘要"
    }
  ]
}
```

`provider` 也可能是 `SearXNG`。`results` 只包含 `dianping.com/shop/...` 页面；结果为空表示当前搜索索引没有命中，不代表点评站内没有相关商户。`online` 和 `searchSucceeded` 为 `true` 表示搜索服务已响应，不代表一定有结果。

错误状态码：`400` 参数无效，`401` 令牌无效，`502` 搜索上游失败，`503` 搜索服务或接口令牌未配置。
