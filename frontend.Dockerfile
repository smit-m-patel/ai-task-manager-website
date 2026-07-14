FROM nginx:alpine

# Copy nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy static frontend assets
COPY public /usr/share/nginx/html

# Support running as non-root user by updating directory permissions
RUN chmod -R a+rwx /var/cache/nginx /var/run /var/log/nginx

# Use non-root nginx user
USER nginx

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
