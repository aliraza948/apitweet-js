const { DEFAULT_BASE_URL } = require("./constants.js");
const { ApitweetError } = require("./errors.js");
const { performRequest } = require("./request.js");

function toArray(value) {
  if (value === undefined || value === null) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

function resolveCookie(options, methodOptions = {}) {
  return methodOptions.cookie ?? options.cookie ?? process.env.APITWEET_COOKIE ?? "";
}

function requireCookie(cookie) {
  if (!cookie) {
    throw new ApitweetError(
      "A cookie is required for this action. Pass cookie in client options or in the method call.",
    );
  }
  return cookie;
}

function createClient(apiKey, options = {}) {
  if (!apiKey) {
    apiKey = process.env.APITWEET_KEY || "";
  }

  const clientOptions = {
    apiKey,
    baseUrl: options.baseUrl || process.env.APITWEET_BASE_URL || DEFAULT_BASE_URL,
    cookie: options.cookie || "",
    headers: options.headers || {},
  };

  async function request(method, path, body, requestOptions = {}) {
    if (!clientOptions.apiKey) {
      throw new ApitweetError(
        "Missing API key. Pass it to createClient(apiKey) or set APITWEET_KEY.",
        {
          data: {
            guidance: "Get an API key at https://apitweet.com/dashboard",
          },
        },
      );
    }

    return performRequest(clientOptions, {
      method,
      path,
      body,
      headers: requestOptions.headers,
    });
  }

  async function publishArticle({ markdown, title, cookie, coverImage, visibility = "Public" }) {
    const resolvedCookie = requireCookie(resolveCookie(clientOptions, { cookie }));
    const allowedVisibilities = new Set(["Public", "Followers", "Mentioned"]);
    if (!allowedVisibilities.has(visibility)) {
      throw new ApitweetError(`Invalid visibility: ${visibility}. Use Public, Followers, or Mentioned.`);
    }
    if (!markdown) {
      throw new ApitweetError("markdown is required to publish an article.");
    }
    if (!title) {
      throw new ApitweetError("title is required to publish an article.");
    }

    const draft = await request("POST", "/x/articles/draft", { cookie: resolvedCookie });
    const articleId = draft.data?.data?.article_id;
    if (!articleId) {
      throw new ApitweetError("Draft response did not contain article_id.", { data: draft.data });
    }

    const articlePath = `/x/articles/${encodeURIComponent(articleId)}`;

    if (coverImage) {
      await request("PUT", `${articlePath}/cover`, {
        cookie: resolvedCookie,
        cover_image: coverImage,
      });
    }

    await request("PUT", `${articlePath}/title`, {
      cookie: resolvedCookie,
      title,
    });

    await request("PUT", `${articlePath}/content`, {
      cookie: resolvedCookie,
      markdown,
    });

    return request("POST", `${articlePath}/publish`, {
      cookie: resolvedCookie,
      visibility,
    });
  }

  return {
    request,

    async search({ query, count = 20, sort = "Latest" } = {}) {
      const searchTerms = toArray(query).filter(Boolean);
      if (searchTerms.length === 0) {
        throw new ApitweetError("search requires a query string or array of terms.");
      }

      return request("POST", "/twitter/advanced_search", {
        searchTerms,
        maxItems: count,
        sortBy: sort,
      });
    },

    async searchUsers({ keyword, count = 20 } = {}) {
      if (!keyword) {
        throw new ApitweetError("searchUsers requires a keyword.");
      }

      return request(
        "GET",
        `/twitter/search-user/${encodeURIComponent(keyword)}/${count}`,
      );
    },

    async users(usernames) {
      const names = toArray(usernames).filter(Boolean);
      if (names.length === 0) {
        throw new ApitweetError("users requires at least one username.");
      }

      return request("POST", "/twitter/users", names);
    },

    async about(screenName) {
      if (!screenName) {
        throw new ApitweetError("about requires a screen name.");
      }

      return request("GET", `/twitter/${encodeURIComponent(screenName)}/about`);
    },

    async followers(screenName, { count = 200 } = {}) {
      if (!screenName) {
        throw new ApitweetError("followers requires a screen name.");
      }

      return request(
        "GET",
        `/twitter/followers/${encodeURIComponent(screenName)}/${count}`,
      );
    },

    async following(screenName, { count = 200 } = {}) {
      if (!screenName) {
        throw new ApitweetError("following requires a screen name.");
      }

      return request(
        "GET",
        `/twitter/following/${encodeURIComponent(screenName)}/${count}`,
      );
    },

    list: {
      async search({ query, count = 20 } = {}) {
        if (!query) {
          throw new ApitweetError("list.search requires a query.");
        }

        return request("POST", "/twitter/list/search", {
          query,
          target_count: count,
        });
      },

      async create({ name, description, cookie, isPrivate = false } = {}) {
        if (!name || !description) {
          throw new ApitweetError("list.create requires name and description.");
        }

        return request("POST", "/twitter/list/create", {
          cookie: requireCookie(resolveCookie(clientOptions, { cookie })),
          list_name: name,
          list_description: description,
          is_private: isPrivate,
        });
      },

      async members(listId, { count = 100 } = {}) {
        if (!listId) {
          throw new ApitweetError("list.members requires a list id.");
        }

        return request(
          "GET",
          `/twitter/list/${encodeURIComponent(listId)}/members/${count}`,
        );
      },

      async subscribers(listId, { count = 100 } = {}) {
        if (!listId) {
          throw new ApitweetError("list.subscribers requires a list id.");
        }

        return request(
          "GET",
          `/twitter/list/${encodeURIComponent(listId)}/subscribers/${count}`,
        );
      },
    },

    article: {
      async markdown(tweetId) {
        if (!tweetId) {
          throw new ApitweetError("article.markdown requires a tweet id.");
        }

        return request("GET", `/x/article/${encodeURIComponent(tweetId)}/markdown`);
      },

      async lookup(tweetIds) {
        const ids = toArray(tweetIds).filter(Boolean);
        if (ids.length === 0) {
          throw new ApitweetError("article.lookup requires at least one tweet id.");
        }

        return request("POST", "/x/article", ids);
      },

      publish: publishArticle,
      publishMd: publishArticle,
    },

    dm: {
      async history({ username, maxId, cookie, proxy } = {}) {
        if (!username) {
          throw new ApitweetError("dm.history requires a username.");
        }

        return request("POST", "/twitter/dm-history", {
          username,
          cookie: requireCookie(resolveCookie(clientOptions, { cookie })),
          ...(maxId ? { max_id: maxId } : {}),
          ...(proxy ? { proxy } : {}),
        });
      },

      async send({ username, text, mediaUrl, replyTo, cookie, proxy } = {}) {
        if (!username || !text) {
          throw new ApitweetError("dm.send requires username and text.");
        }

        return request("POST", "/twitter/send-dm", {
          username,
          msg: text,
          cookie: requireCookie(resolveCookie(clientOptions, { cookie })),
          ...(mediaUrl ? { media: mediaUrl } : {}),
          ...(replyTo ? { reply_to: replyTo } : {}),
          ...(proxy ? { proxy } : {}),
        });
      },
    },

    timeline: {
      async user({ screenName, cursor, count = 20 } = {}) {
        if (!screenName) {
          throw new ApitweetError("timeline.user requires a screen name.");
        }

        return request("POST", `/twitter/${encodeURIComponent(screenName)}/timeline/page`, {
          ...(cursor ? { next_cursor: cursor } : {}),
          count,
        });
      },
    },

    trending: {
      async tweets({ country, topic, content, count = 20 } = {}) {
        if (!country) {
          throw new ApitweetError("trending.tweets requires a country.");
        }

        const params = new URLSearchParams({ country, count: String(count) });
        if (topic) {
          params.set("topic", topic);
        }
        if (content) {
          params.set("content", content);
        }

        return request("GET", `/twitter/global-trending/tweets?${params.toString()}`);
      },
    },

    tweet: {
      async create({
        text,
        mediaUrl,
        delegatedAccount,
        community,
        schedule,
        replyTo,
        cookie,
        proxy,
      } = {}) {
        if (!text) {
          throw new ApitweetError("tweet.create requires text.");
        }

        return request("POST", "/twitter/tweets/create", {
          tweet_content: text,
          cookie: requireCookie(resolveCookie(clientOptions, { cookie })),
          ...(mediaUrl ? { media_url: mediaUrl } : {}),
          ...(delegatedAccount ? { delegated_account_username: delegatedAccount } : {}),
          ...(community ? { community_name: community } : {}),
          ...(schedule ? { schedule } : {}),
          ...(replyTo ? { reply_tweet_id: replyTo } : {}),
          ...(proxy ? { proxy } : {}),
        });
      },

      async quote({ text, quoteUrl, cookie, ...options } = {}) {
        if (!text || !quoteUrl) {
          throw new ApitweetError("tweet.quote requires text and quoteUrl.");
        }

        const createBody = {
          tweet_content: text,
          cookie: requireCookie(resolveCookie(clientOptions, { cookie })),
          quote_tweet_url: quoteUrl,
        };

        const optionalFields = [
          ["mediaUrl", "media_url"],
          ["delegatedAccount", "delegated_account_username"],
          ["community", "community_name"],
          ["schedule", "schedule"],
          ["replyTo", "reply_tweet_id"],
          ["proxy", "proxy"],
        ];

        for (const [optionKey, bodyKey] of optionalFields) {
          if (options[optionKey]) {
            createBody[bodyKey] = options[optionKey];
          }
        }

        return request("POST", "/twitter/tweets/quote", createBody);
      },

      async lookup(tweetIds) {
        const ids = toArray(tweetIds).filter(Boolean);
        if (ids.length === 0) {
          throw new ApitweetError("tweet.lookup requires at least one tweet id.");
        }

        return request("POST", "/twitter/tweets/lookup", ids);
      },

      async replies(tweetId, { count = 50, sort } = {}) {
        if (!tweetId) {
          throw new ApitweetError("tweet.replies requires a tweet id.");
        }

        const querySuffix = sort ? `?sort_by=${encodeURIComponent(sort)}` : "";
        return request(
          "GET",
          `/twitter/tweets/${encodeURIComponent(tweetId)}/replies/${count}${querySuffix}`,
        );
      },

      async like(tweetId, { cookie, proxy } = {}) {
        return request("POST", `/twitter/tweets/${encodeURIComponent(tweetId)}/like`, {
          cookie: requireCookie(resolveCookie(clientOptions, { cookie })),
          ...(proxy ? { proxy } : {}),
        });
      },

      async unlike(tweetId, { cookie, proxy } = {}) {
        return request("DELETE", `/twitter/tweets/${encodeURIComponent(tweetId)}/like`, {
          cookie: requireCookie(resolveCookie(clientOptions, { cookie })),
          ...(proxy ? { proxy } : {}),
        });
      },

      async bookmark(tweetId, { cookie, proxy } = {}) {
        return request("POST", `/twitter/tweets/${encodeURIComponent(tweetId)}/bookmark`, {
          cookie: requireCookie(resolveCookie(clientOptions, { cookie })),
          ...(proxy ? { proxy } : {}),
        });
      },

      async unbookmark(tweetId, { cookie, proxy } = {}) {
        return request("DELETE", `/twitter/tweets/${encodeURIComponent(tweetId)}/bookmark`, {
          cookie: requireCookie(resolveCookie(clientOptions, { cookie })),
          ...(proxy ? { proxy } : {}),
        });
      },

      async retweet(tweetId, { cookie, proxy } = {}) {
        return request("POST", `/twitter/tweets/${encodeURIComponent(tweetId)}/retweet`, {
          cookie: requireCookie(resolveCookie(clientOptions, { cookie })),
          ...(proxy ? { proxy } : {}),
        });
      },

      async unretweet(tweetId, { cookie, proxy } = {}) {
        return request("DELETE", `/twitter/tweets/${encodeURIComponent(tweetId)}/retweet`, {
          cookie: requireCookie(resolveCookie(clientOptions, { cookie })),
          ...(proxy ? { proxy } : {}),
        });
      },
    },

    user: {
      async follow(username, { cookie, proxy } = {}) {
        if (!username) {
          throw new ApitweetError("user.follow requires a username.");
        }

        return request("POST", "/twitter/user/follow", {
          username,
          cookie: requireCookie(resolveCookie(clientOptions, { cookie })),
          ...(proxy ? { proxy } : {}),
        });
      },

      async unfollow(username, { cookie, proxy } = {}) {
        if (!username) {
          throw new ApitweetError("user.unfollow requires a username.");
        }

        return request("DELETE", "/twitter/user/follow", {
          username,
          cookie: requireCookie(resolveCookie(clientOptions, { cookie })),
          ...(proxy ? { proxy } : {}),
        });
      },
    },

    profile: {
      async update({
        name,
        description,
        location,
        website,
        imageUrl,
        bannerUrl,
        cookie,
        proxy,
      } = {}) {
        return request("POST", "/twitter/profile", {
          cookie: requireCookie(resolveCookie(clientOptions, { cookie })),
          ...(name ? { name } : {}),
          ...(description ? { description } : {}),
          ...(location ? { location } : {}),
          ...(website ? { website } : {}),
          ...(imageUrl ? { profile_image: imageUrl } : {}),
          ...(bannerUrl ? { profile_banner: bannerUrl } : {}),
          ...(proxy ? { proxy } : {}),
        });
      },
    },

    auth: {
      async cookieFromAuthToken(authToken) {
        if (!authToken) {
          throw new ApitweetError("auth.cookieFromAuthToken requires an auth token.");
        }

        return request("GET", `/twitter/${encodeURIComponent(authToken)}/cookie`);
      },
    },
  };
}

module.exports = createClient;
module.exports.createClient = createClient;
module.exports.ApitweetError = ApitweetError;
module.exports.DEFAULT_BASE_URL = DEFAULT_BASE_URL;
